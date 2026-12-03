vimport FusionUI
import FunctionPanel
import QtQuick
import VECreator
import GeneralBiz
import VipBiz

PanelSettingsGroup {
    id: root

    property VideoIntelligentQualityViewModel viewModel: VideoIntelligentQualityViewModel{}
    readonly property real rowHeight: 22

    title: i18n.tr("pc_smart_Image_quality")
    width: parent ? parent.width : 0
    useReset: false
    useKeyFrame: false
    alignKeyFrame: true
    useHelp: true
    useHelpToolTip: true
    helpHint: viewModel.questionTip
    vipIdentifier: vip.one_click_image_quality
    collapsible: false

    dataHeight: 0
    visible: viewModel.isVisible
    enabled: viewModel.disableCheckHint === ""
    opacity: enabled ? 1 : 0.3

    useSummary: true
    summary: viewModel.summary
    checked: viewModel.checked
    isMix: viewModel.checkedMix
    disableCheckHint: viewModel.disableCheckHint

    property bool realVisible: visible && parent && parent.visible

    onCheckBtnClicked: {
        vip.trackVipFunctionDetails(vip.one_click_image_quality, "click")
        viewModel.clickEnable(!checked)
    }

    onRealVisibleChanged: {
        if (realVisible && vipIconVisible) {
            vip.trackVipFunctionDetails(vip.one_click_image_quality, "show")
        }
    }

    onVisibleChanged: {
        if (visible) {
            viewModel.reportShow()
        }
    }
}