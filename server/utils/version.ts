// MIRRORED FILE: byte-identical copy exists in the paired repository
// (Dollar <-> worker_server) at the same path. The services deploy
// independently on Render, so there is no shared package; change BOTH
// copies and their tests in the same batch. See DUPLICATION-AR.md in
// worker_server for the inventory and the shared-package plan.
import path from "path";
import fs from "fs";

export const serverStartTime = new Date();

export function getAppBuildSignature(): string {
  let buildSignature = `v-${serverStartTime.getTime().toString(36)}`;
  try {
    const distIndexPath = path.join(process.cwd(), "dist", "index.html");
    if (fs.existsSync(distIndexPath)) {
      const stats = fs.statSync(distIndexPath);
      buildSignature = `b-${stats.mtimeMs.toString(36)}-${stats.size.toString(36)}`;
    }
  } catch (e) {}
  return buildSignature;
}
