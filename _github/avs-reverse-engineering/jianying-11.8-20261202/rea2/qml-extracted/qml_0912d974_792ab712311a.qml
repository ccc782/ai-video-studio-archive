Fimport QtQuick
import GeneralBiz
import VENetworkDetect
import FusionUI
import MaterialPanel

import FunctionPanel
import VECreator
import GeneralBizUI
import DigitalHuman
LVWindow {
    id: root
    property AIGCPhotoAvatarCustomizeDialogViewModel viewModel
    
    fixedWidth: 640
    fixedHeight: 660
    resizable: false
    showMinBtn: false
    showCloseBtn: true
    title:  i18n.tr("avatar_button_ai")
    color: LVColor.Black0
    deleteOnClose: true
    interceptClose: true
    closeOnCtrlW: false
    modality: Qt.ApplicationModal
    onAttemptClose: {
        root.realClose()
        viewModel.realClose()
    }
    
    LVWindow.TitleBar {
        id: titleBar
    }
    Item {
        id: aigcContent
        anchors.fill: parent
        anchors.topMargin: titleBar.height
        AIGCFeedsView {
            id: aiMaterial
            anchors.fill: parent
            visible: root.visible
            viewModel: root.viewModel
            showUpscale: true
            showInspiration: false
            showRandomChange: false
            forceNotShowWelcome: true
            applyTitle: i18n.tr("avatar_button_ai_use")
            promptPlaceHolder: i18n.tr("pc_text_pic_describe")
        }
    }
    Component.onCompleted: {
        viewModel.registerWindow(root)
    }
}
