-- Tot va a l'esquema `base`: les taules de l'eina, a `public`, no hi poden xocar.
CREATE SCHEMA base;

CREATE TABLE base.instancies (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  adreca text NOT NULL UNIQUE CHECK (adreca ~ '^[a-z][a-z0-9-]{0,28}[a-z0-9]$'),
  nom text NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 80),
  -- Sense PIN, només s'hi entra amb un compte.
  pin_xifrat text,
  -- Una instància arxivada ho conserva tot, però només la veu qui és mestre.
  arxivada timestamptz,
  creada timestamptz NOT NULL DEFAULT now()
);

-- Adreces que una instància ha tingut abans: els seus enllaços hi continuen portant.
CREATE TABLE base.adreces_antigues (
  adreca text PRIMARY KEY,
  instancia_id integer NOT NULL REFERENCES base.instancies ON DELETE CASCADE
);

CREATE TABLE base.mestre (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pin_xifrat text NOT NULL
);

CREATE TABLE base.persones (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuari text NOT NULL UNIQUE CHECK (usuari ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  nom text NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 80),
  contrasenya_xifrada text NOT NULL,
  mestre boolean NOT NULL DEFAULT false,
  creada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE base.accessos (
  persona_id integer NOT NULL REFERENCES base.persones ON DELETE CASCADE,
  instancia_id integer NOT NULL REFERENCES base.instancies ON DELETE CASCADE,
  rol text NOT NULL CHECK (rol IN ('propietat', 'administracio', 'moderacio')),
  PRIMARY KEY (persona_id, instancia_id)
);
CREATE INDEX ON base.accessos (instancia_id);

-- Enllaços d'un sol ús. Només se'n desa l'empremta: llegir la taula no deixa entrar enlloc.
CREATE TABLE base.convits (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_xifrat text NOT NULL UNIQUE,
  tipus text NOT NULL CHECK (tipus IN ('acces', 'mestre', 'contrasenya')),
  -- A `contrasenya`, la instància des d'on s'ha fet; buida si l'ha fet un mestre.
  instancia_id integer REFERENCES base.instancies ON DELETE CASCADE,
  rol text CHECK (rol IN ('propietat', 'administracio', 'moderacio')),
  persona_id integer REFERENCES base.persones ON DELETE CASCADE,
  -- Per a qui és, tal com ho ha escrit qui convida
  nom text NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 80),
  -- Buit si s'ha fet amb el PIN mestre
  fet_per integer REFERENCES base.persones ON DELETE CASCADE,
  caduca timestamptz NOT NULL DEFAULT now() + interval '7 days',
  CHECK ((tipus = 'acces') = (rol IS NOT NULL)),
  CHECK ((tipus = 'contrasenya') = (persona_id IS NOT NULL)),
  CHECK (tipus <> 'acces' OR instancia_id IS NOT NULL),
  CHECK (tipus <> 'mestre' OR instancia_id IS NULL)
);

-- De qui és: d'una persona, del PIN d'una instància o, sense res, del PIN mestre.
CREATE TABLE base.sessions (
  token_xifrat text PRIMARY KEY,
  persona_id integer REFERENCES base.persones ON DELETE CASCADE,
  instancia_id integer REFERENCES base.instancies ON DELETE CASCADE,
  caduca timestamptz NOT NULL DEFAULT now() + interval '30 days',
  CHECK (persona_id IS NULL OR instancia_id IS NULL)
);

CREATE TABLE base.intents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- `mestre`, `instancia:3` o `compte:pau`
  clau text NOT NULL,
  quan timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON base.intents (clau, quan);

-- Qui ha fet què. El nom s'hi copia: ha de tenir sentit encara que el compte ja no hi sigui.
CREATE TABLE base.registre (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  instancia_id integer REFERENCES base.instancies ON DELETE CASCADE,
  qui text NOT NULL,
  que text NOT NULL,
  quan timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON base.registre (instancia_id, id DESC);
CREATE INDEX ON base.registre (quan);

-- L'adreça que ha tingut una instància no pot passar a una altra: portaria la gent al lloc equivocat.
CREATE FUNCTION base.comprova_adreca(p_adreca text, p_id integer) RETURNS void AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM base.adreces_antigues
    WHERE adreca = p_adreca AND instancia_id IS DISTINCT FROM p_id
  ) THEN
    RAISE unique_violation USING MESSAGE = 'Aquesta adreça havia estat d''una altra instància';
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION base.crea_instancia(p_adreca text, p_nom text, p_pin text) RETURNS integer AS $$
DECLARE
  v_id integer;
BEGIN
  PERFORM base.comprova_adreca(p_adreca, NULL);
  INSERT INTO base.instancies (adreca, nom, pin_xifrat)
  VALUES (p_adreca, p_nom, p_pin) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION base.canvia_instancia(p_id integer, p_adreca text, p_nom text) RETURNS void AS $$
DECLARE
  v_abans text;
BEGIN
  SELECT adreca INTO v_abans FROM base.instancies WHERE id = p_id FOR UPDATE;
  PERFORM base.comprova_adreca(p_adreca, p_id);
  UPDATE base.instancies SET adreca = p_adreca, nom = p_nom WHERE id = p_id;
  IF v_abans <> p_adreca THEN
    DELETE FROM base.adreces_antigues WHERE adreca = p_adreca;
    INSERT INTO base.adreces_antigues VALUES (v_abans, p_id);
  END IF;
END;
$$ LANGUAGE plpgsql;
