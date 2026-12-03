import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import FusionUI
import TimeLine

import GeneralBiz
import VECreator
import PopupWndMgr
import VipBiz

LVModalDialog {
    id: root
    property FeaturePreviewViewModel viewModel : FeaturePreviewViewModel{}
    deleteOnClose: true
    movable: true
    title: viewModel.title
    fixedWidth: 724
    fixedHeight: viewModel.multiAudioTrackMode ? 616 : 568
    modality: Qt.WindowModal //基类为Qt.ApplicationModal时，useGuide无法保持在窗口上面

    Component.onCompleted: {
        viewModel.setFrameContainer(srcPlayer.frameContainer, featurePlayer.frameContainer)
        viewModel.setWaveItem(srcPlayer.soundWaveItem, featurePlayer.soundWaveItem)
        viewModel.initPlayerItem(srcPlayer.player, featurePlayer.player)
        viewModel.setFeatureLoadingWindow(featurePlayer.loadingView)
    }

    onClosing: {
        viewModel.beforeClose()
    }
    onVisibleChanged: {
        if (visible) {
            viewModel.reportShow()
        }
    }

    Connections {
        target: viewModel
        function onSigPlayProgress(isFeaturePlayer, progress) {
            if(isFeaturePlayer){
                featurePlayer.updatePlayerProgress(progress)
            }else{
                srcPlayer.updatePlayerProgress(progress)
            }
        }
    }
    
    component SplitLine : Item {
        height: 16
        Rectangle {
            color: LVColor.White0A
            height: 2
            width: parent.width
            anchors {
                horizontalCenter: parent.horizontalCenter
            }
        }
    }

    UseGuideNew {
        id: userGuide
        property real xPos: 0
        needWindow: true
        // flags: Qt.FramelessWindowHint | Qt.Popup //(vePlatform.isOSX() ? (Qt.FramelessWindowHint | Qt.Tool | Qt.WindowDoesNotAcceptFocus) : (Qt.FramelessWindowHint| Qt.Tool))
        //property bool _q_macAlwaysShowToolWindow: true
        transientParent: root
        bubbleType: PopupWinMgrDefine.UserBubbleSmartSearch
        scene: PopupWinMgrDefine.kEditorScene
        text: i18n.tr(LVSystemInfo.isMobile ? "pc_m10n_player_tooltip_pad" : "pc_m10n_player_tooltip")
        btnText: i18n.tr("pc_looki_restart_ok_btn")
        direction: "up"
        visible: guideLoaderActive
        hasVideo: false
        autoplay: false
        onlyCloseOnClose: true
        deltaXOffset: width * 0.5 - 8
        objHOffset: 0
        objHCenter: false
        width: 176 + 12
        useNewStyle: true
        guideLoaderActive:  root.viewModel.userGuideVisible
        guideLoaderVisible: guideLoaderActive
        onCloseBtnClicked:{
            root.viewModel.userGuideViewed()
        }
        onLoaded: {
            updatePos()
        }
        function updatePos(){
            if (windowLoaderStatus == Loader.Ready) {
                var pos = featurePlayer.playOperation.mapToGlobal(0, 0)
                showUseGuidePanel(pos.x + featurePlayer.playOperation.width / 2 - userGuide.width / 2, pos.y - userGuide.height)
            }
        }
    }

    ColumnLayout {
        id: contentColumn
        anchors.fill: parent
        anchors.leftMargin: 2
        anchors.rightMargin: 2
        spacing: 1

        LVWindow.TitleBar {
            id: titleBar
            Layout.fillWidth:true
        }
        Item {
            id: content_area
            Layout.fillWidth:true
            Layout.fillHeight:true
            RowLayout {
                anchors.fill: parent
                spacing: 5

                PlayerAndTimeLine{
                    id: srcPlayer
                    height: parent.height
                    Layout.fillWidth: true
                    isFeaturePlayer: false
                    frameContainerVisible: viewModel.frameContainerVisible
                }
                PlayerAndTimeLine{
                    id: featurePlayer
                    height: parent.height
                    Layout.fillWidth: true
                    isFeaturePlayer: true
                    frameContainerVisible: viewModel.frameContainerVisible
                }
            }
        }
        Item {
            height: 20
            Layout.fillWidth: true
        }
        SplitLine {
            Layout.fillWidth: true
            height: 2
        }
        
        Item {
            Layout.fillWidth:true
            height: 54
            VipFeatureBanner {
                id: vipBanner
                anchors.verticalCenter: parent.verticalCenter
                anchors.left: parent.left
                anchors.leftMargin: 16
                vipIdentifier: viewModel.vipIdentifier
                maxWidth: parent.width * 0.56
            }
            LVDialogButtonList {
                id: bottomBtns
                height: 54
                //LVDialogButtonList: 里面已经有 spacing: 12
                anchors.rightMargin: 0
                anchors.verticalCenter: parent.verticalCenter
                anchors.right: parent.right
                anchors.left: vipBanner.right

                confirmBtnText: i18n.tr("pc_m10n_player_btn_add_to_timeline")
                cancelBtnText: i18n.tr("pc_m10n_player_btn_cancel")
                vipIdentifier: viewModel.vipIdentifier

                onCancelBtnClicked: {
                    viewModel.clickCancel()
                    close();
                }
                onConfirmBtnClicked: {
                    viewModel.clickOk()
                }
            }
        }
    }

    Shortcut {
        sequences: VEShortcut.togglePlay
        autoRepeat: false
        onActivated: {
            viewModel.togglePlay(true);
        }
    }
}
