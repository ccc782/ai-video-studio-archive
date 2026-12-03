
import QtQuick
import GeneralBiz
import GeneralBizUI
import FusionUI
import MaterialPanel
import VECreator
import FunctionPanel
import AiTranslate
import TextEditor
import QtQuick.Controls

LVModalDialog {
    id: root

    property VoiceComparisonRecordViewModel viewModel
//    property int pageID: viewModel.pageID
    width: 480
    height: 500
    resizable: false
    showMinBtn: false
    showCloseBtn: true
    title: i18n.tr("pc_overdub_vocal_verification_n")
    color: LVColor.Black0
    deleteOnClose: false
    interceptClose: true
    closeOnCtrlW: false

    // 关闭时候，需要二次确认
    onAttemptClose: {
        if (viewModel.needClose()) {
            root.realClose()
        }
    }
    onClosing: {
//        if (viewModel.pageID === 0) {
//            AITranslateReportManager.reportLegalConfirm("close");
//        } else if (viewModel.pageID === 1) {
//            AITranslateReportManager.reportVoiceConfirmRecordPage("close", "", -1, "");
//        }
//        viewModel.onClosing()
    }
//    onPageIDChanged: {
//        if (pageID == 1) {
//            licenseView.visible = false
//            recordContainter.visible = true
//            width = 480
//            height = 500
//            title = i18n.tr("pc_translate_video_audio")
//            viewModel.switchToRecordView();
//        }
//    }
    Connections {
        target: viewModel
        function onClose() {
//            root.realClose()
        }
    }

    LVWindow.TitleBar {
        id: titleBar
    }


    Item {
        id: contentItem
        anchors.fill: parent
        anchors.topMargin: titleBar.height        

        // 背景图
        Image {
            source: "qrc:/FunctionPanel/resources/Text/AICloneTone/Bg.png"
            width: parent.width
        }

        // 录音页  0
        AudioRecordPanel {
            id: recordContainter
            visible: viewModel.page === 0
            viewModel: root.viewModel
            helpText: i18n.tr("pc_overdub_recorded_verification")
            anchors.fill: parent
        }

        // 处理页  1
        LoadingPage {
            visible: viewModel.page === 1
            anchors.centerIn: parent
            onCancelClicked: viewModel.cancel()
            mainText: i18n.tr("pc_overdub_processing").arg(viewModel.progress)
        }

        // 完成页  2
        VoiceComparisonSuccessPage {
            visible: viewModel.page === 2
            anchors.centerIn: parent
        }
    }
}

