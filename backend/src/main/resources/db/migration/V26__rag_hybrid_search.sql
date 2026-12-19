CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;

ALTER TABLE rag_chunks ADD COLUMN search_vector tsvector;

CREATE FUNCTION rag_chunk_search_vector() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.search_vector := to_tsvector('pg_catalog.simple',
        public.unaccent('public.unaccent', regexp_replace(NEW.content, '[[:punct:]]+', ' ', 'g')));
    RETURN NEW;
END;
$$;

CREATE TRIGGER rag_chunks_search_vector
BEFORE INSERT OR UPDATE OF content ON rag_chunks
FOR EACH ROW EXECUTE FUNCTION rag_chunk_search_vector();

UPDATE rag_chunks SET content = content;
ALTER TABLE rag_chunks ALTER COLUMN search_vector SET NOT NULL;
CREATE INDEX rag_chunks_search_vector_idx ON rag_chunks USING gin (search_vector);
