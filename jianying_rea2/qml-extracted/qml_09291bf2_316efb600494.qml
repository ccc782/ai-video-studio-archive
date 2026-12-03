4import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import GeneralBiz

import FusionUI
import HomeScene
import IntelligentCrop
import VECreator
import MaterialPanel
LVWindow{
    id: root
    fixedHeight: 662 * LVSystemInfo.webViewToQmlScale
    fixedWidth: 1080 * LVSystemInfo.webViewToQmlScale
    interceptClose: true
    modality: Qt.ApplicationModal
    movable: true
    showMinBtn: false
    title: i18n.tr("function_name_intelligent_conversion_ratio")

    property IntelligentCropViewModel baseViewModel: IntelligentCropViewModel{}
    property bool loading: false
    property bool loadFailed: false
    property bool containerVisible: false
    
    Component.onCompleted: {
        containerVisibleTimer.start()
        baseViewModel.init(mainContainer)
        baseViewModel.setTitleBarHeight(titleBar.height)
    }
    
    Timer {
        id: containerVisibleTimer
        interval: 20
        running: false
        repeat: true
        onTriggered: {
            if (titleBar.height > 0) {
                containerVisibleTimer.stop()
                containerVisible = true
            }
        }
    }
    
    Component.onDestruction: {
        containerVisibleTimer.stop()
        containerVisible = false
    }

    onAttemptClose: {
        if(baseViewModel)
            baseViewModel.attemptClose();
        root.realClose();
    }

    onVisibilityChanged:{}

    LVWindow.TitleBar {
        id: titleBar
    }
    
    Rectangle {
        id: vePlayerArea
        color: "transparent"
        anchors {
            fill: parent
            topMargin: titleBar.height
        }
    }
    
    Rectangle {
        id: mainContainer
        anchors {
            top: titleBar.bottom
            left: parent.left
            right: parent.right
            bottom: parent.bottom
        }
        visible: containerVisible
        color: "black"
        PluginApplicationContainer {
            id: webview
            isSingleWindow: true
            isTransparent: false
            isInternal: true
            pluginId: "com.lv.intlcrop"
            pluginVersion: "0.0.1"
            pluginWorkspace: "/lvop_intelligent_crop"
            pluginDevServer: baseViewModel.debugUrl()
            scene: "intlcrop"
            sceneParams: baseViewModel.sceneParams()
            anchors {
                fill: parent
            }
            
            LoadTipPanel {
                id: loadingImage
                failLoadingText: i18n.tr("pc_failed_to_load")
                isLoading: !loadFailed
                loadingText: i18n.tr("loading") + baseViewModel.debugUrl()
                visible: !loading
                onSignalRetry: {
                    webview.reload();
                }
            }
        }
    }
    
    Shortcut {
        id: spaceShortcut
        sequence: "Space"
        onActivated: {
            baseViewModel.onSpaceEvent();
        }
    }
}
