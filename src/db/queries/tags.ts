import { db } from '@/db/kysely/client';
import type { Tag } from '@/types/legislation';
import { ApiError } from '@/lib/core/errors';

// ============================================================================
// TAG CRUD OPERATIONS
// ============================================================================

/**
 * Fetches all tags from the database
 * @returns Array of all tags, ordered by name
 */
export async function getAllTags(tenantId: string): Promise<Tag[]> {
  try {
    const tags = await db
      .selectFrom('tags')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .orderBy('name', 'asc')
      .execute();

    return tags as Tag[];
  } catch (error: any) {
    if (error?.message?.includes('does not exist') || error?.code === '42P01') {
      console.log('Tags table does not exist yet, returning empty array');
      return [];
    }
    console.error('Error fetching tags:', error);
    return [];
  }
}

/**
 * Creates a new tag in the database
 * @param name - Tag name
 * @param color - Optional hex color code
 * @returns The created tag
 * @throws Error if tag creation fails or tag with same name exists
 */
export async function createTag(name: string, color: string | undefined, tenantId: string): Promise<Tag> {
  try {
    console.log('Creating new tag:', name, 'for tenant:', tenantId.slice(0, 6), '...');
    const existingTag = await db
      .selectFrom('tags')
      .select('id')
      .where('name', '=', name.trim())
      .where('tenant_id', '=', tenantId)
      .executeTakeFirst();

    if (existingTag) {
      throw new Error('Tag with this name already exists');
    }

    const newTag = await db
      .insertInto('tags')
      .values({
        name: name.trim(),
        color: color || null,
        tenant_id: tenantId,
      })
      .returningAll()
      .executeTakeFirst();

    if (!newTag) {
      throw new Error('Failed to create tag');
    }

    return newTag as Tag;
  } catch (error) {
    console.error('Error creating tag:', error);
    throw error instanceof Error ? error : new Error('Failed to create tag');
  }
}

/**
 * Updates an existing tag
 * @param id - Tag ID
 * @param name - New tag name
 * @param color - Optional new hex color code
 * @returns The updated tag
 * @throws Error if tag not found or update fails
 */
export async function updateTag(id: string, name: string, color: string | undefined, tenantId: string): Promise<Tag> {
  try {
    const existingTag = await db
      .selectFrom('tags')
      .select(['id', 'tenant_id'])
      .where('id', '=', id)
      .where('tenant_id', '=', tenantId)
      .executeTakeFirst();

    if (!existingTag) {
      throw new Error('Tag not found');
    }

    const duplicateTag = await db
      .selectFrom('tags')
      .select('id')
      .where('name', '=', name.trim())
      .where('id', '!=', id)
      .where('tenant_id', '=', tenantId)
      .executeTakeFirst();

    if (duplicateTag) {
      throw new Error('Tag with this name already exists');
    }

    const updatedTag = await db
      .updateTable('tags')
      .set({
        name: name.trim(),
        color: color || null,
        updated_at: new Date(),
      })
      .where('id', '=', id)
      .where('tenant_id', '=', tenantId)
      .returningAll()
      .executeTakeFirst();

    if (!updatedTag) {
      throw new Error('Failed to update tag');
    }

    return updatedTag as Tag;
  } catch (error) {
    console.error('Error updating tag:', error);
    throw error instanceof Error ? error : new Error('Failed to update tag');
  }
}

/**
 * Deletes a tag from the database
 * Cascade will automatically remove bill_tags associations
 * @param id - Tag ID
 * @throws Error if tag not found or deletion fails
 */
export async function deleteTag(id: string, tenantId: string): Promise<void> {
  try {
    const existingTag = await db
      .selectFrom('tags')
      .select('id')
      .where('id', '=', id)
      .where('tenant_id', '=', tenantId)
      .executeTakeFirst();

    if (!existingTag) {
      throw new Error('Tag not found');
    }

    await db.deleteFrom('tags')
      .where('id', '=', id)
      .where('tenant_id', '=', tenantId)
      .execute();
  } catch (error) {
    console.error('Error deleting tag:', error);
    throw error instanceof Error ? error : new Error('Failed to delete tag');
  }
}

// ============================================================================
// BILL TAG OPERATIONS
// ============================================================================

/**
 * Fetches all tags associated with a specific bill
 * @param billId - Bill ID
 * @returns Array of tags for the bill, ordered by name
 */
export async function getBillTags(billId: string, tenantId: string): Promise<Tag[]> {
  try {
    const tags = await db
      .selectFrom('bill_tags as bt')
      .innerJoin('tags as t', 'bt.tag_id', 't.id')
      .select([
        't.id',
        't.name',
        't.color',
        't.tenant_id',
        't.created_at',
        't.updated_at',
      ])
      .where('bt.bill_id', '=', billId)
      .where('t.tenant_id', '=', tenantId)
      .orderBy('t.name', 'asc')
      .execute();

    return tags as Tag[];
  } catch (error) {
    console.error('Error fetching bill tags:', error);
    return [];
  }
}

/**
 * Fetches tags for multiple bills in a single database query
 * More efficient than calling getBillTags() multiple times
 * @param billIds - Array of bill IDs
 * @returns Object mapping bill IDs to their tag arrays
 */
export async function getBatchBillTags(billIds: string[], tenantId: string): Promise<Record<string, Tag[]>> {
  try {
    if (!Array.isArray(billIds) || billIds.length === 0) {
      return {};
    }

    const billTags = await db
      .selectFrom('bill_tags as bt')
      .innerJoin('tags as t', 'bt.tag_id', 't.id')
      .select([
        'bt.bill_id',
        't.id',
        't.name',
        't.color',
        't.tenant_id',
        't.created_at',
        't.updated_at',
      ])
      .where('bt.bill_id', 'in', billIds)
      .where('t.tenant_id', '=', tenantId)
      .orderBy('t.name', 'asc')
      .execute();

    const tagsByBillId = billTags.reduce((acc, row) => {
      if (!acc[row.bill_id]) {
        acc[row.bill_id] = [];
      }
      acc[row.bill_id].push({
        id: row.id,
        name: row.name,
        color: row.color,
        tenant_id: row.tenant_id,
        created_at: row.created_at,
        updated_at: row.updated_at,
      } as Tag);
      return acc;
    }, {} as Record<string, Tag[]>);

    billIds.forEach(billId => {
      if (!tagsByBillId[billId]) {
        tagsByBillId[billId] = [];
      }
    });

    return tagsByBillId;
  } catch (error) {
    console.error('Error fetching batch bill tags:', error);
    return {};
  }
}

/**
 * Updates tags for a specific bill
 * Replaces all existing tags with the new set
 * @param billId - Bill ID
 * @param tagIds - Array of tag IDs to associate with the bill
 * @returns Array of tags now associated with the bill
 * @throws ApiError 404 if the bill is not found, 400 if any tag ID isn't this tenant's
 */
export async function updateBillTags(billId: string, tagIds: string[], tenantId: string): Promise<Tag[]> {
  try {
    console.log('Updating bill tags for billId:', billId.slice(0, 6), '...');
    const bill = await db
      .selectFrom('bills')
      .select('id')
      .where('id', '=', billId)
      .executeTakeFirst();

    if (!bill) {
      throw new ApiError('BILL_NOT_FOUND', 404, 'Bill not found');
    }

    // Validate the whole set BEFORE touching anything: an id from another
    // tenant, or a tag deleted after the picker loaded, must fail the request
    // without erasing the bill's current tags.
    const uniqueTagIds = [...new Set(tagIds)];
    if (uniqueTagIds.length > 0) {
      const validTags = await db
        .selectFrom('tags')
        .select('id')
        .where('id', 'in', uniqueTagIds)
        .where('tenant_id', '=', tenantId)
        .execute();

      if (validTags.length !== uniqueTagIds.length) {
        throw new ApiError('INVALID_TAG_IDS', 400, 'One or more tag IDs are invalid');
      }
    }

    // Replace this tenant's tags on the bill atomically, so a failed insert
    // (e.g. a tag deleted between the check and here) rolls the delete back.
    await db.transaction().execute(async (trx) => {
      await trx
        .deleteFrom('bill_tags')
        .where('bill_id', '=', billId)
        .where('tag_id', 'in',
          trx.selectFrom('tags').select('id').where('tenant_id', '=', tenantId)
        )
        .execute();

      if (uniqueTagIds.length > 0) {
        await trx
          .insertInto('bill_tags')
          .values(uniqueTagIds.map((tagId) => ({ bill_id: billId, tag_id: tagId })))
          .execute();
      }
    });

    const updatedTags = await db
      .selectFrom('bill_tags as bt')
      .innerJoin('tags as t', 'bt.tag_id', 't.id')
      .select([
        't.id',
        't.name',
        't.color',
        't.tenant_id',
        't.created_at',
        't.updated_at',
      ])
      .where('bt.bill_id', '=', billId)
      .where('t.tenant_id', '=', tenantId)
      .orderBy('t.name', 'asc')
      .execute();

    return updatedTags as Tag[];
  } catch (error) {
    // Not-found / invalid-id are expected outcomes, not errors to report.
    if (error instanceof ApiError) throw error;
    console.error('Error updating bill tags:', error);
    throw error instanceof Error ? error : new Error('Failed to update bill tags');
  }
}

/** Rows per bill_tags insert in bulkUpdateBillTags (2 params each). */
const BULK_TAG_INSERT_CHUNK = 5000;

/**
 * Adds or removes the given tags on many bills at once. Unlike updateBillTags
 * this never touches tags outside `tagIds`, so each bill keeps its other tags.
 * @param billIds - Bills to change; ids not on the caller's board are skipped
 * @param tagIds - Tags to add or remove; all must belong to the tenant
 * @param mode - 'add' (already-tagged bills are left alone) or 'remove'
 * @param userId - The caller, for the My Bills half of the board check
 * @returns Each changed bill's full tag list for this tenant
 * @throws Error if any tag ID is invalid for the tenant
 */
export async function bulkUpdateBillTags(
  billIds: string[],
  tagIds: string[],
  mode: 'add' | 'remove',
  tenantId: string,
  userId: string
): Promise<Record<string, Tag[]>> {
  if (billIds.length === 0 || tagIds.length === 0) return {};

  const validTags = await db
    .selectFrom('tags')
    .select('id')
    .where('id', 'in', tagIds)
    .where('tenant_id', '=', tenantId)
    .execute();

  if (validTags.length !== new Set(tagIds).size) {
    throw new Error('One or more tag IDs are invalid');
  }

  // Only bills the bulk dialog could have listed: tracked by someone in this
  // org (the org board), or by the caller or their supervised interns in any
  // tenant (My Bills, which also covers user_bills rows left with
  // tenant_id = NULL). Stops a crafted call from attaching the org's tags to
  // bills outside its board.
  const boardBills = await db
    .selectFrom('user_bills')
    .select('bill_id')
    .distinct()
    .where('bill_id', 'in', billIds)
    .where((eb) =>
      eb.or([
        eb('tenant_id', '=', tenantId),
        eb('user_id', '=', userId),
        eb('user_id', 'in', eb.selectFrom('supervisor_users').select('user_id').where('supervisor_id', '=', userId)),
      ])
    )
    .execute();
  const existingIds = boardBills.map((b) => b.bill_id).filter((id): id is string => id !== null);
  if (existingIds.length === 0) return {};

  if (mode === 'add') {
    const rows = existingIds.flatMap((billId) => validTags.map((t) => ({ bill_id: billId, tag_id: t.id })));
    // Two bound params per row; chunk so a big selection stays under
    // Postgres's 65,535-parameter limit. One transaction keeps it all-or-nothing.
    await db.transaction().execute(async (trx) => {
      for (let i = 0; i < rows.length; i += BULK_TAG_INSERT_CHUNK) {
        await trx
          .insertInto('bill_tags')
          .values(rows.slice(i, i + BULK_TAG_INSERT_CHUNK))
          .onConflict((oc) => oc.columns(['bill_id', 'tag_id']).doNothing())
          .execute();
      }
    });
  } else {
    await db
      .deleteFrom('bill_tags')
      .where('bill_id', 'in', existingIds)
      .where('tag_id', 'in', validTags.map((t) => t.id))
      .execute();
  }

  return getBatchBillTags(existingIds, tenantId);
}
