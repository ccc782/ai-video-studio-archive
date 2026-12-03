3import QtQuick
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import FusionUI

import VECreator
LVWindow {
    id: root
    width: 304
    height: 226
    showMinBtn: false
    showCloseBtn: false
    resizable: false
    modality: Qt.ApplicationModal
    Item {
        anchors.fill: parent
        ColumnLayout {
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.leftMargin: 40
            anchors.rightMargin: 40
            spacing: 0
            Text {
                text: i18n.tr("pc_cloud_subscription_success")
                Layout.fillWidth: true
                font: LVFont.H4Headline20
                color: LVColor.Grey6
                Layout.topMargin: 40
            }
            Text {
                text: i18n.tr("pc_we_will_continue_to_provide")
                color: LVColor.Grey2
                font: LVFont.SubtitleRegular12
                Layout.topMargin: 10
                Layout.fillWidth: true
                wrapMode: Text.Wrap
            }
            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: 32
                Layout.preferredWidth: 224
                Layout.topMargin: 34
                radius: 4
                color: LVColor.Brand_Primary_Default
                Text {
                   anchors.centerIn: parent
                   text: i18n.tr("pc_carry out")
                   color: "#FFFFFF"
                   font: LVFont.ButtonSemibold11
                }
                MouseArea {
                    anchors.fill: parent
                    onClicked: {
                        root.close();
                    }
                }
            }

        }
    }
}
