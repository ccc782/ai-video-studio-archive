&import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import FusionUI
import GeneralBiz
import GeneralBizUI

Item {
    anchors.fill: parent
    Repeater {
        model: CommandMgr.editorShortCutList
        delegate: Item {
            Shortcut {
                sequences : modelData.shortcut
                enabled: !modelData.preempted && modelData.enabled && modelData.visible && VEShortcut.editShortcutEnabled && !VEMask.maskVisible && !OOBEWindowViewModel.OOBEEnabled
                onActivated:  {
                    CommandMgr.onShortCut(modelData.type)
                }
                onActivatedAmbiguously: {
                    onActivated()
                }
            }
        }
    }
    MultiCameraShortCut{}
}
