=import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

import VECreator
import FusionUI
import SceneManager
LVWindow {
    id: root
    fixedWidth: 440
    fixedHeight: 393
    color: LVColor.Black2
    property AeroTipViewModel viewModel: null

    deleteOnClose: true
    resizable: false
    showMinBtn: false

    ColumnLayout {
        anchors {
            fill: parent
            topMargin: 36
            bottomMargin: 16
            leftMargin: (440 - 308) / 2
            rightMargin: (440 - 308) / 2
        }
        spacing: 5
        Image {
            id: themeImg
            Layout.alignment: Qt.AlignHCenter
            Layout.preferredWidth: 308
            Layout.preferredHeight: 158
            source: "qrc:/VECreator/resources/windows/aero_themes.webp"
            sourceSize: Qt.size(308 * 2, 158 * 2)
        }
        Item {
            Layout.fillHeight: true
        }
        Text {
            Layout.alignment: Qt.AlignHCenter
            Layout.preferredWidth: themeImg.width
            text: i18n.tr("change_to_areo")
            font: LVFont.H5Headline16
            color: LVColor.Brand_Primary_Default
            wrapMode: Text.Wrap
        }
        Text {
            Layout.alignment: Qt.AlignHCenter
            Layout.preferredWidth: themeImg.width
            text: i18n.tr("editor_gui_change_areo")
            font: LVFont.ButtonRegular11
            color: LVColor.Grey2
            wrapMode: Text.Wrap
        }
        Item {
            Layout.fillHeight: true
        }
        LVButton {
            Layout.alignment: Qt.AlignRight
            primary: true
            text: i18n.tr("pc_settings")
            onClicked: viewModel?.setAero()
        }
        Item {
            Layout.fillHeight: true
        }
    }
}
