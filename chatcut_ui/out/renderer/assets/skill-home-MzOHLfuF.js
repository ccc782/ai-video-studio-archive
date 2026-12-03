import { gp as useParams, e0 as useLocation, j as jsxRuntimeExports } from "./index-B3mT3MQl.js";
import { lD as SkillRunPage, lE as SkillPage } from "./app-layout-DcAoVnas.js";
import "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
function SkillHomeRoute() {
  const {
    id
  } = useParams();
  const {
    pathname
  } = useLocation();
  if (id && pathname.startsWith("/runs/")) return /* @__PURE__ */ jsxRuntimeExports.jsx(SkillRunPage, { runId: id }, id);
  if (id) return /* @__PURE__ */ jsxRuntimeExports.jsx(SkillPage, { skillId: id }, id);
  return null;
}
export {
  SkillHomeRoute as default
};
