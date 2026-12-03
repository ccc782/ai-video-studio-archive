import { Button } from "../src/button";
import { Checkbox } from "../src/checkbox";
import { Input } from "../src/input";
import {
  WorkspaceField,
  WorkspaceList,
  WorkspaceMessage,
  WorkspacePage,
  WorkspaceRow,
  WorkspaceSection,
} from "../src/workspace-page";

/** Canonical composition reference; data, effects and localization belong to callers. */
export function WorkspaceExample() {
  return (
    <WorkspacePage
      actions={
        <Button size="sm" variant="ghost">
          Reset
        </Button>
      }
      description="Review the current tracks before applying your changes."
      footer={
        <>
          <Button size="sm" variant="outline">
            Cancel
          </Button>
          <Button size="sm">Review changes</Button>
        </>
      }
      title="Audio balance"
    >
      <WorkspaceSection
        description="Keep the original recording audible."
        title="Speech"
      >
        <WorkspaceList>
          <WorkspaceRow
            actions={
              <Button size="sm" variant="ghost">
                Inspect
              </Button>
            }
            description="Three linked clips · original sound"
            leading={
              <Checkbox
                aria-label="Include interview recording"
                defaultChecked
              />
            }
            title="Interview recording"
          />
          <WorkspaceRow
            description="Track names and translations share the available width."
            title="A long descriptive track name that must wrap inside a narrow docked workspace"
          />
        </WorkspaceList>
      </WorkspaceSection>
      <WorkspaceSection title="Music">
        <WorkspaceField
          description="This changes the music track only."
          label="Level (dB)"
        >
          {(control) => <Input {...control} defaultValue={-18} type="number" />}
        </WorkspaceField>
        <WorkspaceMessage>Changes are ready to review.</WorkspaceMessage>
      </WorkspaceSection>
    </WorkspacePage>
  );
}
