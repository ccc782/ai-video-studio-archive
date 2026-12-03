limport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import AIWriter
LVWindow {
    id: root
    property AiWriteToolDialogController viewModel: null
    property rect activeItemGlobalRect: Qt.rect(0,0,0,0)
    property int popupTopMargin: 8

    readonly property real titleBarHeight: AiWriterProperty.titleBarHeight
    readonly property real titleBarBottomPadding: AiWriterProperty.titleBarBottomPadding

    Connections{
        target: viewModel
        function onSigReadyToShow(){
            show()
        }
    }

    Connections {
        target: VEMask
        function onMaskVisibleChanged() {
            if (VEMask.maskVisible) {
                root.darken()
            } else {
                root.cancelDarken()
            }
        }
    }

    showCloseBtn: false
    showMaxBtn: false
    showMinBtn: false
    resizable: false
    modality: Qt.ApplicationModal
    enableFixMacBackgroundColor: true

    width: 408
    height: 128
    minimumWidth: 408
    //minimumHeight: 128
    color: LVColor.Black3

    deleteOnClose: true
    interceptClose: true

    // 告诉viewModel窗口要关闭了
    onAttemptClose: {
        let canClose = content.dialogClosing()
        if(canClose){
            //ai帮写页关闭上报埋点
            if(content.currentIndex === 4){
                if(content.helpWrite){
                    content.helpWrite.trackHelpWriteActionEvent("","","close")
                }
            }

            root.realClose()
        }
    }

    titleBarItem: Item {
        id: titleItem
        height: root.titleBarHeight
        width: root.width
    }



    ColumnLayout {
        id: contentLayout
        width: parent.width
        spacing: 0

        AiWriterToolComponets.AiWriterTitleBar {
            id: titleBar
            Layout.fillWidth: true
            Layout.preferredHeight: root.titleBarHeight

            onSigCloseClicked: {
                root.close()
            }

            Component.onCompleted: {
                root.helper.addTitleBarExcludeItem(titleBar.closeBtnItem)
            }
        }

        Item {
            id: emptyArea
            Layout.fillWidth: true
            Layout.preferredHeight: root.titleBarBottomPadding
        }

        AiWriterPanelPage {
            id: content
            dialogViewModel: viewModel
            Layout.fillWidth: true
            Layout.preferredHeight: height
            onHeightChanged: {
                root.height = content.height + root.titleBarHeight + root.titleBarBottomPadding
                
                let screenRect = appContext.mainWindowScreenRect
                console.log("[ai writer tool window]:root.y " + root.y + ",root.height: " + root.height + ", screenRect.height: " + screenRect.height)
                if ((root.y + root.height) > (screenRect.y + screenRect.height)) {
                    root.y = screenRect.y + screenRect.height - root.height
                }
            }
        }
    }

    Image {
        id: dialogBackground
        source: "qrc:/ArticleVideo/resources/article_video_background.webp"
        width: root.width
        height: root.height
    }


    function show() {
        if (activeItemGlobalRect === Qt.rect(0,0,0,0)) {
            console.log("[ai writer tool window]: can not find active item")
            return
        }
        if (LVSystemInfo.isMobile){
            Qt.inputMethod.hide()
        }

        let globalPoint = Qt.point(activeItemGlobalRect.x, activeItemGlobalRect.y)
        let screenRect = appContext.mainWindowScreenRect
        let itemX = globalPoint.x - ((root.width) - (activeItemGlobalRect.width))
        let itemY = globalPoint.y + activeItemGlobalRect.height + popupTopMargin

        itemX = Math.max(itemX, screenRect.x)

        if ((itemX + root.width) > (screenRect.x + screenRect.width)) {
            itemX = screenRect.x + screenRect.width - root.width
        }

        if ((itemY + root.height) > (screenRect.y + screenRect.height)) {
            itemY = screenRect.y + screenRect.height - root.height
        }

        root.x = itemX
        root.y = itemY
        root.visible = true
    }
}
