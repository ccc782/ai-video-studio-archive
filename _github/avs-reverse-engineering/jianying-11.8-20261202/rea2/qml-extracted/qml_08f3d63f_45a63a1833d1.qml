
Timport QtQuick
import FusionUI

import GeneralBiz
import GeneralBizUI
import FunctionPanel
import Export
import VipBiz

Column {
    id: root

    property ExportSuperResolutionOptionsViewModel viewModel: ExportSuperResolutionOptionsViewModel{}
    readonly property double rowHeight: 22
    readonly property real innerLineSpacing: 8
    readonly property real firstColumnWidth: LVFusionConfig.exportTableLabelWidth

    width: parent.width
    height: root.implicitHeight
    spacing: 4
    visible: root.viewModel.superResolutionVisible
    enabled: root.viewModel.superResolutionCheckable

    ExportTableRowItem {
        id: superResolutionItem
        property VipProperty vipProperty: VipProperty {
            identifier: vip.super_resolution
        }
        isVipFun: vipProperty.isVip
        quesIconLeftOnVip: true
        isLimitFreeFunc: vipProperty.isLimitFree
        tableLabelFixWidth: firstColumnWidth * 2
        text: i18n.tr("pc_export_super_resolution")
        tipText: i18n.tr("pc_export_super_resolution_example")

        contentItem: Column {
            height: Math.max(implicitHeight, root.rowHeight)
            spacing: root.innerLineSpacing
            VESwitchButton {
                id: superResolutionCheckBtn
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                width: 36
                height: 16
                checkable: root.viewModel.superResolutionCheckable
                enabled: checkable
                checked: root.viewModel.superResolutionEnable
                disableIconColor: "#484848"
                disableBgColorOff: "#262628"
                onClicked: {
                    root.viewModel.setSuperResolutionEnable(checked)
                }
                Connections {
                    target: root.viewModel

                    function onSuperResolutionEnableChanged() {
                        superResolutionCheckBtn.checked = root.viewModel.superResolutionEnable
                    }
                }
            }
        }
    }
    //补分辨率tip
    Text {
        id: superResolutionDisableTip
        anchors.left: parent.left
        anchors.right: parent.right
        wrapMode: Text.WordWrap
        verticalAlignment: Qt.AlignVCenter
        height: 16 * lineCount
        color: !root.viewModel.superResolutionTipColorRed ? LVColor.Grey2 : "#FE2A54"
        font: LVFont.ButtonRegular11
        text: root.viewModel.superResolutionTip
        visible: root.viewModel.superResolutionTip.length > 0
    }
}