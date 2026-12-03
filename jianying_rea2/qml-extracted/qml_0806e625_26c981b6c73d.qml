import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import PersonalPage
Rectangle {
    id: root
    property bool selected: false
    property bool actived: secondaryTabItemMouseArea.containsMouse || selected
    property bool hasMenu: false
    property string title: ""
    height: 24
    width: contentLayout.width + 12 + (hasMenu ? 9 : 12)
    radius: 21
    border.color: LVColor.Brand_Primary_Default
    border.width: actived ? 1 : 0
    color: LVColor.Clear

    signal clicked

    Rectangle {
        anchors.fill: parent
        radius: 21
        color: actived ? LVColor.Brand_Primary_Default : LVColor.White0A
        opacity: actived ? 0.12 : 1
    }

    RowLayout {
        id: contentLayout
        height: 16
        spacing: 5
        anchors {
            verticalCenter: parent.verticalCenter
            left: parent.left
            leftMargin: 12
        }

        Text {
            id: secondaryTabText
            Layout.alignment: Qt.AlignVCenter
            verticalAlignment: Text.AlignVCenter
            text: title
            font: LVFont.ButtonSemibold11
            color: actived ? LVColor.White0 : LVColor.Text_Primary
            height: 16
        }

        LVSVGImage {
            id: arrow_img
            visible: hasMenu
            Layout.alignment: Qt.AlignVCenter
            source: "qrc:/GeneralBiz/personal_page/Resources/arrow_down.svg"
        }
    }

    MouseArea {
        id: secondaryTabItemMouseArea
        anchors.fill: parent
        hoverEnabled: true
        onClicked: {
            root.clicked()
        }
    }
}
