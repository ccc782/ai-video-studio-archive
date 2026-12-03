	Mimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import GlobalSettingDialog
import HomeScene

import VECreator
import Purchase
import GeneralBizUI
import account_service
ColumnLayout {
    id: root
    property real lineHeight: 22
    property real firstColumnWidth: 80
    property color headerTextColor: LVColor.Text_Primary
    property string title: ""
    property string content: ""
    property color contentColor: LVColor.White0
    property bool warningVisible: false
    property string warningText: ""
    spacing: 4
    signal clicked()
    Layout.fillWidth: true
    RowLayout {
        Layout.preferredHeight: root.lineHeight
        Layout.fillWidth: true
        spacing: textSpacing

        VETextWithTip {
            Layout.preferredWidth: root.firstColumnWidth
            text: root.title
            horizontalAlignment: Text.AlignLeft
            verticalAlignment: Text.AlignVCenter
            font: LVFont.ButtonRegular11
            color: root.headerTextColor
            elide: Text.ElideRight
        }

        VETextWithTip {
            Layout.fillWidth: true
            Layout.maximumWidth: implicitWidth + 2
            text: root.content
            horizontalAlignment: Text.AlignLeft
            verticalAlignment: Text.AlignVCenter
            font: LVFont.ButtonSemibold11
            textFormat: Text.PlainText
            color: root.contentColor
            elide: Text.ElideRight
        }

        PrimaryButton {
            Layout.preferredWidth: root.lineHeight
            Layout.preferredHeight: root.lineHeight
            radius: 4
            icon: "qrc:/GeneralBiz/global_setting_dialog/resources/edit.svg"
            iconWidth: 16
            iconHeight: 16
            normalColor: LVColor.Indigo0
            maskDisabledColor: LVColor.Alpha40B
            onClicked: {
                root.clicked()
            }
        }
    }

    Text {
        visible: root.warningVisible
        Layout.alignment: Qt.AlignRight
        Layout.preferredHeight: implicitHeight
        text: root.warningText
        horizontalAlignment: Text.AlignLeft
        verticalAlignment: Text.AlignVCenter
        font.pixelSize: 11
        color: LVColor.State_Warning_Pressed
        wrapMode: Text.Wrap
    }
}
