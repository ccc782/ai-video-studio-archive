import QtQuick
import QtQuick.Shapes
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import Material

Rectangle {
    id : root
    color: LVColor.Fill_Background_Level4
    radius: 8
    property alias imageSrc: imageView.source
    property alias importFrom: importFromText.text
    property alias title: titleView.text

    signal clickedButton()

    Column {
        id: middle_container
        anchors {
            left: parent.left
            right: parent.right
            verticalCenter: parent.verticalCenter
        }
        spacing: 2

        Image {
            id: imageView
            anchors.horizontalCenter: parent.horizontalCenter
            width: 48
            height: 48
        }

        Item {
            width: parent.width
            height: 12
        }

        Text {
            id: importFromText
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            color: LVColor.Text_Tertiary
            font: LVFont.TextMedium11
            elide: Text.ElideMiddle
            visible: text.length !==0 
        }

        Text {
            id: titleView
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            color: LVColor.Text_Primary
            font: LVFont.H5Headline16
            elide: Text.ElideMiddle
        }
    }

    MouseArea {
        anchors.fill:parent
        onClicked: {
            root.clickedButton()
        }
    }
}