]import QtQuick
import FusionUI
import GeneralBizUI
import FunctionPanel
import Export
import VipBiz

//ai超清画质
ExportTableRowItem {
    id: root

    property ExportVideoEnhanceOptionsViewModel viewModel: ExportVideoEnhanceOptionsViewModel{}
    readonly property double rowHeight: 22
    readonly property real innerLineSpacing: 8
    readonly property real firstColumnWidth: LVFusionConfig.exportTableLabelWidth

    vipIdentifier: vip.video_export_enhance
    text: i18n.tr("pc_m10n_export_ultra_hd_switch")
    tipText: root.viewModel.videoEnhanceTips
    visible: root.viewModel.videoEnhanceOptionsVisible
    tableLabelFixWidth: firstColumnWidth * 2
    opacity: root.viewModel.videoEnhanceCheckable? 1.0: 0.7
    toolTipClickToShow: LVSystemInfo.isIOS
    toolTipNeedClickEvent: LVSystemInfo.isIOS
    toolTipCanShowTips: true

    contentItem: Column {
        height: Math.max(root.implicitHeight, root.rowHeight)
        spacing: root.innerLineSpacing
        VESwitchButton {
            id: videoEnhanceCheckBtn
            anchors.right: parent.right
            width: 36
            height: 16
            // anchors.verticalCenter: parent.verticalCenter
            checkable: root.viewModel.videoEnhanceCheckable
            enabled: true
            checked: root.viewModel.videoEnhanceEnable
            disableIconColor: "#484848"
            disableBgColorOff: "#262628"
            opacity: root.viewModel.videoEnhanceCheckable ? 1.0: 0.7
            onClicked: {
                if (!root.viewModel.videoEnhanceCheckable) {
                    return
                }
                root.viewModel.videoEnhanceEnable = checked
                vip.trackVipFunctionDetails(vip.video_export_enhance, "entrance_click", {"enter_source": "ai_hd_export_pc_switch"})
            }
            Connections {
                target: root.viewModel

                function onVideoEnhanceEnableChanged() {
                    videoEnhanceCheckBtn.checked = root.viewModel.videoEnhanceEnable
                    console.log("videoEnhanceCheckBtn onVideoEnhanceEnableChanged :", videoEnhanceCheckBtn.checked)
                }
            }
        }
                                        
        Item {
            anchors.fill: parent
            LVToolTip {
                anchors.fill: parent
                visible: !root.viewModel.videoEnhanceCheckable
                text: i18n.tr("pc_exp_ai_uhd_no")
                needDelayShow: false
                canShowTips: true
                clickToShow: LVSystemInfo.isMobile
                needClickEvent: LVSystemInfo.isMobile
            }
        }
    }
    onVisibleChanged: {
        if (visible) {
            vip.trackVipFunctionDetails(vip.video_export_enhance, "entrance_show", {"enter_source": "ai_hd_export_pc_switch"})
        }
    }
}
