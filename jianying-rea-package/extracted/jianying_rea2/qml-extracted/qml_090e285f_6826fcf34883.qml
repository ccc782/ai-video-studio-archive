
jimport FusionUI
import MaterialPanel
import GeneralBiz
import GeneralBizUI
import QtQuick
import FunctionPanel
import QtQuick.Controls
import AiTranslate

LVModalDialog {
    id: root
    property AiTranslateDialogViewModel viewModel
    property int pageID: viewModel.pageID
    width: 320
    height: 360
    resizable: false
    showMinBtn: false
    showCloseBtn: true
    title: i18n.tr("pc_translate_statement")
    color: LVColor.Black0
    deleteOnClose: true
    interceptClose: true
    closeOnCtrlW: false

    // 关闭时候，需要二次确认
    onAttemptClose: {
        if (viewModel.needClose()) {
            root.realClose()
        }
    }
    onClosing: {
        if (viewModel.pageID === 0) {
            AITranslateReportManager.reportLegalConfirm("close");
        } else if (viewModel.pageID === 1) {
            AITranslateReportManager.reportVoiceConfirmRecordPage("close", "", -1, "");
        }
        viewModel.onClosing()
    }
    onPageIDChanged: {
        if (pageID == 1) {
            licenseView.visible = false
            recordContainter.visible = true
            width = 480
            height = 500
            title = i18n.tr("pc_translate_video_audio")
            viewModel.switchToRecordView();
        }
    }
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
        Component.onCompleted: {
        }
        Item {
            anchors.fill: parent
            // 条款页  0  kTerms
            AiTranslateLicenseView {
                id: licenseView
                visible: true
                anchors.centerIn: parent
                link1: viewModel.licenseLink1()
                link2: viewModel.licenseLink2()
                record_expire_time: viewModel.recordExpireTime()
                onStartBtnClicked: (checked) =>{
                    viewModel.startAuthenticationClicked(checked)
                }
                onLinkActivated: (link) => {
                    viewModel.openUrl(link)
                }
            }
            // 录音页  1  kRecording
            AudioRecordPanel {
                id: recordContainter
                visible: false
                viewModel: root.viewModel
                anchors.fill: parent
                helpText: i18n.tr("pc_translate_statement_jy_n").arg(viewModel.recordExpireTime())
            }
        }
    }
}
