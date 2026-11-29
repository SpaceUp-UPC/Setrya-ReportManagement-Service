import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateReportRequestDto } from './create-report-request.dto.js';

const valid = {
  type: 'HOME_HISTORY',
  spaceId: '1',
  periodStart: '2026-01-01T00:00:00.000Z',
  periodEnd: '2026-01-04T00:00:00.000Z',
  format: 'CSV',
};

async function errorsFor(overrides: Record<string, unknown> = {}) {
  const dto = plainToInstance(CreateReportRequestDto, {
    ...valid,
    ...overrides,
  });
  return validate(dto);
}

describe('CreateReportRequestDto spaceId', () => {
  it.each(['1', 'space-1', '3f2b8c1e-5d4a-4e7b-9c1a-2b6d8e0f1a3c'])(
    'accepts %s',
    async (spaceId) => {
      expect(await errorsFor({ spaceId })).toHaveLength(0);
    },
  );

  it('accepts a 64-character id', async () => {
    expect(await errorsFor({ spaceId: 'a'.repeat(64) })).toHaveLength(0);
  });

  it.each([
    ['empty', ''],
    ['longer than 64 characters', 'a'.repeat(65)],
    ['not a string', 1],
  ])('rejects a spaceId that is %s', async (_label, spaceId) => {
    const errors = await errorsFor({ spaceId });
    expect(errors.map((e) => e.property)).toContain('spaceId');
  });
});
