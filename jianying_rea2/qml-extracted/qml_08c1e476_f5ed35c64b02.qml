Limport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQml
import QtQuick.Window
import Qt5Compat.GraphicalEffects

import VECreator
import GeneralBizUI


import FusionUI
Item {
	id: root
	anchors {
		left: parent.left
		right: parent.right
		bottom: parent.bottom
	}

    property bool panelFold: true
    signal foldItemClick()

	height: 40

	Image {
        id: avatarMaskImg
        visible: root.panelFold
        anchors.bottom: parent.bottom
        anchors.left: parent.left
        width: parent.width
        height: 40
        source: LVColor.Enable_New_Color_Table ? "qrc:/FunctionPanel/resources/Text/Align/new_color_table_defaultStyleItemMask.svg" : "qrc:/FunctionPanel/resources/Text/Align/defaultStyleItemMask.svg"
        sourceSize: Qt.size(width, height)
    }

    Image {
        id: avatarUnfoldImg
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 4
        anchors.horizontalCenter: parent.horizontalCenter
        height: 12
        width: 12
        visible: root.visible
        rotation: root.panelFold? 0: 180
        source: "qrc:/FunctionPanel/resources/Text/Align/defaultStyleUnfold.svg"
        sourceSize: Qt.size(width, height)
    }

    LVToolTip {
        anchors.fill: parent
        cursorShape: Qt.PointingHandCursor
        offsetY: 10
        needClickEvent: true
        needFollowMouse: true
        text: root.panelFold ? i18n.tr("pc_digital_expand") : i18n.tr("pc_digital_fold")
        onClicked: {
            root.foldItemClick()
        }
    }
}