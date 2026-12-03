k﻿import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import MaterialPanel
import FunctionPanel
import VECreator
import VipBiz

Item {
    id:root
    property VideoVelocitySpeedItemData itemData: null
    property bool selected: false
    signal itemClick()

    VEGridItemButton {
        id: itemBtn
        anchors.fill: parent
        title: itemData.title
        iconUrl: root.visible ? itemData.iconUrl : ""
        selected: root.selected
        showloading: itemData.loading
        imageFillMode: Image.PreserveAspectCrop
        onClick: {
            root.itemClick();
        }
    }

    VipIcon {
        id: vipLogo
        isVip: itemData.isVip
        anchors {
            right: parent.right
            rightMargin: 4
            top: parent.top
            topMargin: 4
        }
    }
}

