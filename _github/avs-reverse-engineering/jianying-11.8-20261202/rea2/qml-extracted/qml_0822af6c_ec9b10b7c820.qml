mimport QtQuick
import QtQuick.Window
import GeneralBiz
import MaterialPanel
import Player

import VECreator
import FusionUI
import GeneralBizUI
import QtQuick.Controls
import QtQuick.Layouts
Window {
    id:root
    flags: LVSystemInfo.isOhos ? Qt.FramelessWindowHint | Qt.Window : Qt.FramelessWindowHint | Qt.Window | Qt.Tool
    color: LVColor.Clear

    property MultiCameraViewModel viewModel: MultiCameraViewModel{}
    property QtObject ownerWindow: null
    property alias panelBody: panelBody
    property alias content: root.contentItem

    readonly property bool maskVisible: VEMask.maskVisible || viewModel.forceMask

    onTransientParentChanged: {
        if (ownerWindow == null)
            ownerWindow = transientParent;
    }
    Connections {
        target: viewModel
        //VEModeBtn 控件会改 selected_index 的值，属性绑定会失效
        function onMultiLayoutModeIndexChanged(v) {
            multiLayoutModeBtn.selected_index = v
        }
    }
    onActiveChanged: {
        viewModel.onActiveChanged(active)
    }

    ColumnLayout {
        id: contentColumn
        anchors.fill: parent
        spacing: 1

        Item {
            id: panelHead
            anchors.top: parent.top
            anchors.right:parent.right

            Layout.fillWidth:true
            height: viewModel.constPanelHeadHeight
            VEComboBox {
                id: multiLayoutModeBtn
                anchors.right:parent.right
                anchors.rightMargin:10
                anchors.top: parent.top
                anchors.topMargin: 16
                width: CAPCUT ?  120 : 57
                height: 24
                selectedIndex: viewModel.multiLayoutModeIndex
                overrideTransientParent: true

                items: [i18n.tr("pc_multi_camera_angles_four"), i18n.tr("pc_multi_camera_angles_nine")]
                onSelectIndexChanged: {
                    viewModel.updateMultiLayoutMode(multiLayoutModeBtn.selectedIndex)
                }
            }
        }
        Item {
            id: panelBody
            Layout.fillWidth:true
            Layout.fillHeight: true
            Repeater {
                id: propertyGroup
                model: viewModel.displayItems
                MultiCameraItem {
                    viewModel : root.viewModel
                    itemValue: modelData
                }
            }
            //DEBUG
            //Rectangle {
            //    id: realCanvas
            //    anchors.fill: parent
            //    color: LVColor.Clear
            //    border.color: LVColor.State_Warning_Pressed
            //}
        }

        Item {
            anchors.bottom:parent.bottom
            Layout.fillWidth:true
            height: viewModel.constPanelBottomHeight
            MultiCameraPage {
                id: panelBottom
                anchors.verticalCenter: parent.verticalCenter
                Layout.fillWidth:true
                height: 24
                viewModel: root.viewModel
            }
        }
    }

    Rectangle {
        // 黑色遮罩
        id: maskRectangle
        color: "black"
        opacity: 0.6
        anchors.fill : parent
        visible: root.maskVisible
        MouseArea {
            anchors.fill: parent
            hoverEnabled: true
        }
    }
}
