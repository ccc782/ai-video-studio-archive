import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import GeneralBizUI
LVModalDialog {
    id: root
    fixedHeight: 140
    fixedWidth: 352

    property real progress: 0.92
    readonly property real fixProgress: Math.max(Math.min(progress, 1) , 0)
    property bool cancelClicked: false

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 16
        spacing: 8

        Text {
            font: LVFont.H5Headline16
            color: LVColor.Text_Primary
            text: i18n.tr("pc_downloading_ing")
        }
        
        Text {
            color: LVColor.Text_Tertiary
            font: LVFont.ButtonRegular11
            text: i18n.tr("pc_multi_camera_current_progress").arg((root.progress * 100).toFixed(2))
        }
        Item {
            Layout.fillWidth: true
            Layout.preferredHeight: 2
            Rectangle {
               anchors.fill: parent
               color: LVColor.Black4
            }

            Rectangle {
               anchors.fill: parent
               color: LVColor.Brand_Primary_Default
               radius: 1
               anchors.rightMargin: (1 - fixProgress) * parent.width
            }
        }
        LVButton {
            Layout.alignment: Qt.AlignRight
            text: i18n.tr("pc_cloud_file_upload_click_new_download_button")
            onClicked: {
                root.cancelClicked = true;
                root.close()
            }
        }
    }
}
