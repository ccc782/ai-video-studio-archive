'import QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel
import GeneralBizUI

import VECreator

/**************************************************************************
*   @fileName      ImportSubtitlesView.qml
*   @projectName   JianyingPro
*   @date          2022-03-28
*   @author        全泽宇
*   @brief         “文本” / “导入字幕” 右侧的网格界面的单个元素
*   @copyright     Copyright © 2022 Bytedance All rights reserved.
**************************************************************************/



// 本地字幕的网格列表中的单个元素
ResourceInfoView {
    id: root
    baseViewModel: null

    width: 78
    height: 78
    radius: 8

    property var loadNone: 0
    property var loading: 1
    property var loaded: 2
    
    property bool fileDelete: baseViewModel ? baseViewModel.fileStatus == 1 : false
    property bool fileNoAccess: baseViewModel ? (baseViewModel.fileStatus == 2 || baseViewModel.fileStatus == 3) : false
    property bool fileDamage: baseViewModel ? baseViewModel.fileStatus == 4 : false
    property bool fileUnsupported: baseViewModel ? baseViewModel.isUnsupported : false
    property bool fileLost: fileDelete || fileNoAccess || fileDamage || fileUnsupported
    property bool fileError: fileLost || fileUnsupported

    property var subtitleTitle: baseViewModel ? baseViewModel.title : ""
    property var subtitleIconPath: baseViewModel ? baseViewModel.image : ResourceUtil.defaultMusicCoverImage()

    onRightClicked: {
        if (baseViewModel && baseViewModel.isCanBeDel) {
            rightMenu.popup()
        }
        if (baseViewModel) {
            baseViewModel.rightBtnClicked()
        }
    }

    contentView: Column {
        anchors.fill: parent
        spacing: 2

        //封面
        Rectangle {
            id: picContainer
            color: LVColor.Clear
            radius: 8
            width: 78
            height: 78

            Image {
                id: pic
                source: root.subtitleIconPath  //图标
                fillMode: Image.Stretch
                anchors.fill: parent
                smooth: true
                visible: false
            }
            //圆角
            Rectangle {
                id: _mask
                color: "black"
                anchors.fill: parent
                radius: picContainer.radius
                visible: false
                antialiasing: true
                smooth: true
            }
            OpacityMask {
                id: mask_image
                anchors.fill: pic
                source: pic
                maskSource: _mask
                visible: true
                antialiasing: true
            }
        }

        // 下方文件名
        Text {
            id: titleLabel
            text: subtitleTitle
            color: LVColor.Text_Tertiary
            font: LVFont.OverlineRegular10
            elide: Text.ElideMiddle
            layer.enabled: true
            width: picContainer.width
            height: 17   // 默认 14
        }
    }

    Rectangle {
        id: coverMask
        anchors.fill: parent
        color: LVColor.Alpha20B
        visible: baseViewModel !== null && !baseViewModel.isNullFilter
                 && baseViewModel.selected
    }

    LVMenu {
        id: rightMenu
        modal: true

        Action {
            text: i18n.tr("pc_delete")
            onTriggered: {
                if (baseViewModel) {
                    baseViewModel.remove("menu")
                }
            }
        }
    }

    onVisibleChanged: {
        if (baseViewModel) {
            baseViewModel.visible = visible
        }
    }

    Component.onCompleted: {
        if (baseViewModel) {
            baseViewModel.visible = visible
        }
    }

    Component.onDestruction: {
        if (baseViewModel) {
            baseViewModel.visible = false
        }
    }
}
