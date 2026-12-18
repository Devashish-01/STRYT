import { describe, expect, it } from "vitest";
import { applyLiteralFunctionPatches, sqlLayoutFingerprint } from "../scripts/check-migration-drift.mjs";

describe("release drift comparisons", () => {
  it("recognises formatting changes without ignoring changed literals or logic", () => {
    expect(sqlLayoutFingerprint("select f( 1, 2 )")).toBe(sqlLayoutFingerprint("select f(1,2)"));
    expect(sqlLayoutFingerprint("select f('a, b')")).not.toBe(sqlLayoutFingerprint("select f('a,b')"));
    expect(sqlLayoutFingerprint("select f(1, 2)")).not.toBe(sqlLayoutFingerprint("select f(1, 3)"));
    expect(sqlLayoutFingerprint("select f(1, 2)")).not.toBe(sqlLayoutFingerprint("select f(12)"));
  });

  it("applies a literal definition replacement only to the intended function when executed", () => {
    const patch = `do $patch$
      declare v_def text := pg_get_functiondef('public.example()'::regprocedure);
      begin v_new := replace(v_def, 'old()', 'private.new(id)'); execute v_new; end $patch$;`;
    const def = { body: "returning old(), title", argCount: 0 };
    const functions = new Map([["example", def]]);
    applyLiteralFunctionPatches(patch.replace("execute v_new;", ""), functions, "ignored.sql");
    applyLiteralFunctionPatches(patch.replace("example()", "other()"), functions, "unrelated.sql");
    expect(def.body).toBe("returning old(), title");
    applyLiteralFunctionPatches(patch, functions, "change.sql");
    expect(def).toMatchObject({ body: "returning private.new(id), title", file: "change.sql" });
  });
});
