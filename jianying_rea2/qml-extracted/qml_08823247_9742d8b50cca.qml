import FusionUI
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

QUIShapeRectangle {
    id: root
    width: 56
    height: 56
    radius: 8
    color: highlight ? LVColor.Transparency_White_010 : LVColor.Transparency_White_006
    borderWidth: 1
    borderColor: highlight ? LVColor.Line_Level3 : LVColor.Line_Level2
    borderStyle: Qt.DashLine
    dashPattern: [3, 2]
    opacity: root.enabled ? 1 : 0.4

    property alias refrenceText: referenceTextItem.text
    property alias refrenceIcon: referenceIconItem.source
    property var checkSuffixFunction: null
    property bool segmentsDragOver: false   // 片段拖拽经过时
    property bool highlight: mouseArea.containsMouse || segmentsDragOver

    // signal clicked()
    signal dropped(var urls)
    signal selectFromTimeline()
    signal uploadFromLocal()
    signal clicked()

    Column {

        anchors.centerIn: parent
        spacing: 4
        Image {
            id: referenceIconItem
            width: 14
            height: 14
            anchors.horizontalCenter: parent.horizontalCenter
            sourceSize: Qt.size(28, 28)
        }
        Text {
            id: referenceTextItem
            font: LVFont.ButtonRegular11
            color: LVColor.Text_Placeholder
            anchors.horizontalCenter: parent.horizontalCenter
        }
    }

    DropArea {
        anchors.fill: parent
        onEntered: drag => {
             var accept = false
            if (drag.hasUrls) {
                accept = true
            }
            drag.accepted = accept
        }
        onExited: {
        }
        onDropped: {
            drop.accepted = true
            if(drop.hasUrls && root.checkSuffixFunction && root.checkSuffixFunction(drop.urls)) {
                root.dropped(drop.urls)
            }
        }
    }

    MouseArea {
        id: mouseArea
        anchors.fill: parent
        enabled: root.enabled
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: {
            referenceMenu.x = root.width / 2
            referenceMenu.y = root.height / 2 + 4
            referenceMenu.popupInWindow()
            root.clicked()
        }
    }

    LVMenu {
        id: referenceMenu
        visible: false

        LVMenuItem {
            text: i18n.tr("pc_multimodal_gen_material_panel_track")
            textFont: LVFont.ButtonSemibold11
            menuItemHeight: 32
            iconUrl: "qrc:/MaterialPanel/resource/Aigc/select_from_timeline.svg"
            iconWidth: 20
            iconHeight: 20
            iconSpacing: 6

            onTriggered: {
                referenceMenu.close()
                root.selectFromTimeline()
            }
        }

        LVMenuItem {
            text: i18n.tr("pc_multimodal_gen_material_panel_upload")
            textFont: LVFont.ButtonSemibold11
            menuItemHeight: 32
            iconUrl: "qrc:/MaterialPanel/resource/Aigc/select_from_local.svg"
            iconWidth: 20
            iconHeight: 20
            iconSpacing: 6

            onTriggered: {
                root.uploadFromLocal()
                referenceMenu.close()
            }
        }

        onVisibleChanged: {
            appContext.updatePopupList(this, visible)
        }
    }
}
