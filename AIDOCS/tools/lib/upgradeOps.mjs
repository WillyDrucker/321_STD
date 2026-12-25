// upgradeOps.mjs - the manifest op types and their handlers. Every handler takes (op, index,
// source, root, dryRun) and returns { applied, deferred?, note }: applied did the change,
// deferred is a customization skip that stays pending, and neither is a no-op. A dry run decides
// without writing. Registry ops live in upgradeOpsRegistry.mjs, tree ops in upgradeOpsFiles.mjs.

import { applyAutoMemoryRetire } from "./retireAutoMemory.mjs";
import {
  applyFileAddTemplate,
  applyFileDelete,
  applyFolderAdd,
  applySectionTextDiff,
  applySkillDelete,
  applySkillRename,
} from "./upgradeOpsFiles.mjs";
import {
  applyDictionaryExtend,
  applyDictionaryRename,
  applyRegistryExtend,
  applyRegistryRename,
} from "./upgradeOpsRegistry.mjs";

export const HANDLERS = {
  skill_delete: applySkillDelete,
  skill_rename: applySkillRename,
  registry_extend: applyRegistryExtend,
  registry_rename: applyRegistryRename,
  dictionary_rename: applyDictionaryRename,
  dictionary_extend: applyDictionaryExtend,
  file_add_template: applyFileAddTemplate,
  file_delete: applyFileDelete,
  folder_add: applyFolderAdd,
  section_text_diff: applySectionTextDiff,
  automemory_retire: applyAutoMemoryRetire,
};
