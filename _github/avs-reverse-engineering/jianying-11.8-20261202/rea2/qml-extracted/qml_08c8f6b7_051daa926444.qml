	!import QtQuick
import FusionUI

QUIShapeRectangle {
    id: root

    property string text: ""
    property bool clickable: false
    property string tooltipText: ""
    property string iconSource: "qrc:/Agent/resources/credits-diamond.svg"
    property color normalColor: "#14FFFFFF"
    property color hoverColor: "#20FFFFFF"
    property color textColor: "#CCCCCC"
    property int horizontalPadding: 6
    property int badgeHeight: 16
    property int badgeRadius: 8
    property int iconWidth: 11
    property int iconHeight: 15
    property int contentSpacing: 1
    property font textFont: LVFont.TextMedium9

    signal clicked()

    width: badgeContent.implicitWidth + horizontalPadding * 2
    height: badgeHeight
    radius: badgeRadius
    color: badgeMouseArea.containsMouse && badgeMouseArea.enabled ? hoverColor : normalColor
    borderColor: "transparent"
    borderWidth: 0

    // 设计师要求：8% 白色内描边 0.5px
    Rectangle {
        anchors.fill: parent
        radius: root.badgeRadius
        color: "transparent"
        border.color: Qt.rgba(1, 1, 1, 0.08)
        border.width: 0.5
        antialiasing: true
    }

    Row {
        id: badgeContent
        anchors.centerIn: parent
        spacing: contentSpacing
        height: parent.height

        Image {
            width: root.iconWidth
            height: root.iconHeight
            anchors.verticalCenter: parent.verticalCenter
            source: root.iconSource
            sourceSize: Qt.size(width * 2, height * 2)
        }

        Text {
            text: root.text
            color: root.textColor
            font: root.textFont
            height: parent.height
            verticalAlignment: Text.AlignVCenter
        }
    }

    MouseArea {
        id: badgeMouseArea
        anchors.fill: parent
        hoverEnabled: true
        enabled: root.clickable
        cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
        onClicked: {
            root.clicked()
        }
    }

    LVToolTip {
        x: parent.width / 2
        y: parent.height + 4
        containsMouseArea: false
        visible: badgeMouseArea.containsMouse && badgeMouseArea.enabled && root.tooltipText.length > 0
        text: root.tooltipText
    }
}
