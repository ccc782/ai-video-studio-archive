(import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
Item {
    id: root
    property bool sortEventEnable: true
    property bool descendingOrder: true // 是否是降序
    property bool seleceted: false
    property alias title: itemText.text
    property alias sortArrowImage: memberNameSortArrow.source

    readonly property int layoutWidth: itemLayout.implicitWidth

    height: itemLayout.implicitHeight
    width: itemLayout.implicitWidth

    signal sortOrderClicked()

    RowLayout {
        id: itemLayout
        spacing: 2
        Text {
            id: itemText
            font: LVFont.ButtonSemibold11
            color: LVColor.Grey0
        }
        Image {
            id: memberNameSortArrow
            visible: sortEventEnable && seleceted
            rotation: descendingOrder ? 0 : 180
            source: "qrc:/HomeScene/resources/enterprise_sort_arrow.svg"
            width: 12
            height: 12
            sourceSize: Qt.size(width, height)
        }
    }

    MouseArea {
        visible: sortEventEnable
        anchors.fill: itemLayout
        cursorShape: Qt.PointingHandCursor
        onClicked: {
            sortOrderClicked()
        }
    }
}
