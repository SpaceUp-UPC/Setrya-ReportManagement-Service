import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Space Management ids are not guaranteed to be UUIDs (e.g. "1"), so
 * reports.space_id must hold arbitrary strings.
 */
export class ChangeSpaceIdToVarchar1762819200003 implements MigrationInterface {
  name = 'ChangeSpaceIdToVarchar1762819200003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reports" ALTER COLUMN "space_id" TYPE character varying USING "space_id"::text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Fails if any row holds a value that is not a valid UUID (e.g. "1").
    await queryRunner.query(
      `ALTER TABLE "reports" ALTER COLUMN "space_id" TYPE uuid USING "space_id"::uuid`,
    );
  }
}
