2import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import Export
import FusionUI

import VECreator
LVMenu {
    id: root
    width: unreadCount > 99 ? 100 : (unreadCount == 0 ? 72 : 92)
    property int unreadCount: 0

    signal showReviewClick()
    signal publishReviewClick()

    closePolicy: Popup.CloseOnPressOutside

    LVMenuItem {
        RowLayout {
            anchors.centerIn: parent
            id: showReviewLayout
            spacing: 0
            Text {
                text: i18n.tr("visit_review")
                font: LVFont.ButtonSemibold11
                color: LVColor.White0
                Layout.alignment: Layout.verticalCenter
            }

            Rectangle {
                Layout.preferredHeight: 14
                Layout.preferredWidth: countText.implicitWidth + 8
                Layout.leftMargin: unreadCount >= 99 ? 2 : 10
                radius: 7
                color: LVColor.Brand_Primary_Default
                visible: unreadCount > 1
                Text {
                    id:countText
                    color: LVColor.White0
                    font.pixelSize: 10
                    text: unreadCount > 99 ? "99+" : unreadCount
                    anchors.centerIn: parent
                }
            }

            Rectangle {
                Layout.preferredHeight: 8
                Layout.preferredWidth: 8
                Layout.leftMargin: 10
                radius: 4
                color: LVColor.Brand_Primary_Default
                visible: unreadCount == 1
            }
        }
        onTriggered: root.showReviewClick()
    }

    LVMenuItem {
        onTriggered: root.publishReviewClick()
        Text {
            text: i18n.tr("publish_review")
            font: LVFont.ButtonSemibold11
            color: LVColor.White0
            anchors.verticalCenter: parent.verticalCenter
            anchors.leftMargin: showReviewLayout.x
            anchors.left: parent.left
        }
    }
}
