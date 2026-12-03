timport FusionUI
import FunctionPanel
import Purchase 1.0
import Qt5Compat.GraphicalEffects
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import MaterialPanel

import GeneralBiz
import VECreator
import GeneralBizUI
import Player
import account_service
import VipBiz

LVPopupWindow {
    id: root

    signal itemSelected(string type, string itemId)
    signal tabClicked(string tabName)
    signal characterTabClicked(string tabName)

    backgroundColor: LVColor.Fill_Background_Level4
    flags: {
        if (LVSystemInfo.isMac) return Qt.Tool | Qt.FramelessWindowHint
        if (LVSystemInfo.isOhos) return Qt.FramelessWindowHint | Qt.NoDropShadowWindowHint
        return Qt.FramelessWindowHint
    }
    modality: Qt.NonModal
    visible: false
    shadowRadius: LVSystemInfo.isOhos ? 0 : 100

    content: Item {
        width: 320
        height: 368

        ReferAssetPanelView {
            id: referAssetPanelView
            anchors.fill: parent
            
            onHidePanel: {
                root.visible = false
            }
            
            onItemSelected: (type, itemId) => {
                root.itemSelected(type, itemId)
            }
            
            onTabClicked: (tabName) => {
                root.tabClicked(tabName)
            }
            
            onCharacterTabClicked: (tabName) => {
                root.characterTabClicked(tabName)
            }
        }
    }

    onVisibleChanged: {
        referAssetPanelView.onHostWindowVisibleChanged(visible)
        appContext.updatePopupList(this, visible)
    }
}
