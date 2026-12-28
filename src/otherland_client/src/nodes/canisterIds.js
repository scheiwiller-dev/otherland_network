/** Deploy-time canister ids for the user node, Administrator, and frontend. */

export const CANISTER_IDS = {
  USER_NODE: process.env.ICP_CLI_CID_USER_NODE,
  ADMINISTRATOR: process.env.ICP_CLI_CID_ADMINISTRATOR,
  OTHERLAND_CLIENT: process.env.ICP_CLI_CID_OTHERLAND_CLIENT,
};
