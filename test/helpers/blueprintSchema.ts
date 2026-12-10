import Ajv2020 from 'ajv/dist/2020';
import { expect } from 'vitest';
import schema from '../contract/blueprint-0.7.0.schema.json';

const validate = new Ajv2020({ strict: false, allErrors: true }).compile(schema);

/** Fails with the schema's complaints unless `payload` is a valid Blueprint 0.7.0 screen. */
export function expectValidBlueprint(payload: unknown) {
    const valid = validate(payload);
    expect(valid ? [] : validate.errors, 'Blueprint 0.7.0 schema errors').toEqual([]);
}
