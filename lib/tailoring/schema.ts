/**
 * All a model may change. There is no field for a name, title, company, date,
 * qualification or new skill, so none of those can be invented.
 */

import { z } from "zod";
import { storable } from "@/lib/profile/schema";

// The ids are the model's words too, and the whole reply is stored.

/** Ids of one list, in their new order. Empty leaves the list as it is. */
const order = z.object({ ids: z.array(storable), reason: storable });

/** A closed shape, as structured output handles best. Checked after. */
export const tailoringReplySchema = z.object({
  rewrites: z.array(
    z.object({
      targetId: storable,
      text: storable,
      sourceIds: z.array(storable),
      reason: storable,
    }),
  ),
  bulletOrders: z.array(order.extend({ entryId: storable })),
  skillOrder: order,
  projectOrder: order,
});

export type TailoringReply = z.infer<typeof tailoringReplySchema>;
