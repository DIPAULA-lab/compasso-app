#!/usr/bin/env python3
"""Exporta um snapshot consistente dos documentos locais para importar no Supabase.

Não modifica o SQLite de origem, não acessa a rede e não exporta a tabela settings
(credenciais Google/Strava). Arquivos pessoais ficam em diretório ignorado no Git.
"""

import argparse
import collections
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import uuid


def json_text(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sql_literal(value):
    # Standard conforming strings é ativado no script gerado.
    if '\x00' in value:
        raise ValueError('O PostgreSQL não aceita caracteres NUL em texto.')
    return "'" + value.replace("'", "''") + "'"


def read_snapshot(database):
    with sqlite3.connect(database.resolve().as_uri() + '?mode=ro', uri=True) as cx:
        cx.execute('PRAGMA query_only=ON')
        cx.execute('BEGIN')
        rows = cx.execute(
            'SELECT collection, id, data, updated_at FROM docs ORDER BY collection, id'
        ).fetchall()
        cx.commit()
    documents = []
    for collection, identity, raw, updated_at in rows:
        value = json.loads(raw)
        if not isinstance(value, dict):
            raise ValueError(f'Documento inválido: {collection}/{identity}')
        # Validação antecipada para evitar uma importação parcial.
        dt.datetime.fromisoformat(updated_at.replace('Z', '+00:00'))
        for text in (collection, identity, raw):
            sql_literal(text)
        documents.append({
            'collection': collection, 'id': identity, 'source_json': raw,
            'source_updated_at': updated_at,
            'source_sha256': hashlib.sha256(raw.encode('utf-8')).hexdigest(),
        })
    if not documents:
        raise ValueError('O banco não contém documentos; nada foi exportado.')
    return documents


def make_manifest(documents, exported_at):
    fingerprint = hashlib.sha256(json_text(documents).encode('utf-8')).hexdigest()
    counts = dict(sorted(collections.Counter(d['collection'] for d in documents).items()))
    tasks = [json.loads(d['source_json']) for d in documents if d['collection'] == 'tasks']
    categories = next((json.loads(d['source_json']).get('items', []) for d in documents
                       if d['collection'] == 'meta' and d['id'] == 'categories'), [])
    return {
        'format': 'compasso-cloud-snapshot-v1',
        'snapshot_id': str(uuid.uuid5(uuid.NAMESPACE_URL, 'compasso:' + fingerprint)),
        'source_sha256': fingerprint, 'exported_at': exported_at,
        'document_count': len(documents), 'collection_counts': counts,
        'task_counts': {'open': sum(not t.get('done') for t in tasks),
                        'done': sum(bool(t.get('done')) for t in tasks)},
        'category_count': len(categories),
        'source_latest_update': max(d['source_updated_at'] for d in documents),
        'excluded': ['SQLite settings: Google/Strava credentials and tokens'],
    }


def verification_sql(manifest):
    sid = sql_literal(manifest['snapshot_id']) + '::uuid'
    expected = manifest['document_count']
    counts = sql_literal(json_text(manifest['collection_counts'])) + '::jsonb'
    return f"""
do $compasso_verify$
declare actual_count integer; actual_counts jsonb;
begin
  select count(*) into actual_count from compasso_private.import_documents
    where snapshot_id = {sid};
  if actual_count <> {expected} then
    raise exception 'Compasso: contagem divergente: % / {expected}', actual_count;
  end if;
  select jsonb_object_agg(collection, n) into actual_counts from (
    select collection, count(*) as n from compasso_private.import_documents
      where snapshot_id = {sid} group by collection
  ) counts;
  if actual_counts is distinct from {counts} then
    raise exception 'Compasso: contagem por coleção divergente';
  end if;
  if exists (
    select 1 from compasso_private.import_documents where snapshot_id = {sid}
      and encode(sha256(convert_to(source_json, 'UTF8')), 'hex') <> source_sha256
  ) then
    raise exception 'Compasso: conteúdo alterado na transferência';
  end if;
end $compasso_verify$;

select collection, count(*) as records,
       bool_and(encode(sha256(convert_to(source_json, 'UTF8')), 'hex') = source_sha256) as content_verified
from compasso_private.import_documents
where snapshot_id = {sid}
group by collection order by collection;
"""


def import_sql(documents, manifest, schema):
    sid = sql_literal(manifest['snapshot_id']) + '::uuid'
    metadata = ', '.join((sid, sql_literal(manifest['source_sha256']),
                          sql_literal(manifest['exported_at']) + '::timestamptz',
                          str(manifest['document_count']),
                          sql_literal(json_text(manifest['collection_counts'])) + '::jsonb'))
    values = []
    for d in documents:
        values.append('(' + ', '.join((sid, sql_literal(d['collection']),
            sql_literal(d['id']), sql_literal(d['source_json']),
            sql_literal(d['source_updated_at']) + '::timestamptz',
            sql_literal(d['source_sha256']))) + ')')
    # O snapshot tem identidade derivada do conteúdo. Reexecutá-lo não duplica dados.
    statements = ["begin;\nset local standard_conforming_strings = on;\n", schema,
        'insert into compasso_private.imports '
        '(snapshot_id, source_sha256, exported_at, expected_count, collection_counts)\n'
        f'values ({metadata}) on conflict (snapshot_id) do nothing;\n']
    for start in range(0, len(values), 100):
        statements.append('insert into compasso_private.import_documents '
            '(snapshot_id, collection, id, source_json, source_updated_at, source_sha256)\nvalues\n' +
            ',\n'.join(values[start:start + 100]) +
            '\non conflict (snapshot_id, collection, id) do nothing;\n')
    statements.extend((verification_sql(manifest), '\ncommit;\n'))
    return '\n'.join(statements)


def import_schema_sql():
    # A migração é a fonte do schema privado embutido no SQL de importação.
    matches = sorted((Path(__file__).resolve().parents[1] / 'supabase' / 'migrations').glob('*_import_schema.sql'))
    if len(matches) != 1:
        raise RuntimeError('Esperada exatamente uma migração *_import_schema.sql')
    return matches[0].read_text(encoding='utf-8')


def export_snapshot(database, output):
    documents = read_snapshot(database)
    now = dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z')
    manifest = make_manifest(documents, now)
    schema = import_schema_sql()
    output.mkdir(parents=True, exist_ok=False, mode=0o700)
    os.chmod(output, 0o700)
    collections_data = {}
    for doc in documents:
        collections_data.setdefault(doc['collection'], {})[doc['id']] = json.loads(doc['source_json'])
    files = {
        'backup.json': json.dumps({'app': 'compasso', 'version': 1, 'exportedAt': now,
                                  'collections': collections_data}, ensure_ascii=False, indent=2),
        'manifest.json': json.dumps(manifest, ensure_ascii=False, indent=2),
        'documents.json': json.dumps(documents, ensure_ascii=False, indent=2),
        '01-import-private.sql': import_sql(documents, manifest, schema),
        '02-verify.sql': verification_sql(manifest),
    }
    for name, text in files.items():
        path = output / name
        with path.open('x', encoding='utf-8') as stream:
            os.chmod(path, 0o600)
            stream.write(text + '\n')
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, default=Path.home() / 'Compasso/dados',
                        help='pasta de compasso.db; somente leitura')
    parser.add_argument('--out', type=Path, required=True,
                        help='nova pasta privada de saída, fora dos arquivos publicados')
    args = parser.parse_args()
    manifest = export_snapshot(args.data.expanduser() / 'compasso.db', args.out.expanduser())
    print(json.dumps({'output': str(args.out.resolve()), **manifest}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
