/**************************************************************************
 *   @fileName      PluginWindowView.qml
 *   @projectName   VideoFusion
 *   @date          2023-10-10
 *   @author        chendanzi
 *   @brief         插件独立窗口
 *   @copyright     Copyright © 2023 Bytedance All rights reserved.
 **************************************************************************/

import QtQuick
import FusionUI
import VECreator
import GeneralBiz

LVWindow {
    id: root
    height: 662
    width: 1080
    resizable: true
    interceptClose: true
    modality: viewModel.isModal ? Qt.ApplicationModal : Qt.NonModal
    movable: true
    title: viewModel.pluginName
    showMinBtn: false

    property var viewModel: null

    onAttemptClose: {
        mainContainer.visible = false
        root.realClose()
    }

    LVWindow.TitleBar {
        id: titleBar
    }

    Component.onCompleted: {
        mainContainer.visible = true
    }

    Rectangle {
        id: mainContainer
        anchors {
            top: titleBar.bottom
            left: parent.left
            right: parent.right
            bottom: parent.bottom
        }
        visible: false
        color: "black"
        PluginApplicationContainer {
            id: webview
            isSingleWindow: true
            isTransparent: false
            pluginId: viewModel.pluginID
            pluginVersion: viewModel.pluginVersion
            pluginFullWorkspace: viewModel.pluginWorkSpace
            pluginDevServer: viewModel.debugServerURL
            isInternal: viewModel.isInternal
            scene: viewModel.scene
            jsonParams: viewModel.jsonParams
            anchors {
                fill: parent
            }
        }
    }
}