Simport QtQuick
import GeneralBiz
import GeneralBizUI
import FusionUI

import FunctionPanel
import Export

Row{
    id: root
    spacing: 4
    property ExportRemoveAigcWatermarkViewModel viewModel: ExportRemoveAigcWatermarkViewModel{}
    visible: root.viewModel.newAigcWatermarkEnable && root.viewModel.removeAIgcWatermarkVisible
    
    Component.onCompleted: {
        if(visible){
            root.viewModel.trackingVisible()
        }
    }
    
    VECheckBox{
        id: checkbox
        title: i18n.tr("pc_export_settings_remove_aigc_watermark_switch_title")
        checked: viewModel.removeAigcWatermarkChecked
        onClicked: viewModel.setChecked(checked)
        gapOfLabelNIcon: 8
    }
    Connections{
        target: viewModel
        onRemoveAigcWatermarkCheckedChanged: {
            checkbox.checked = viewModel.removeAigcWatermarkChecked
        }
    }
    VEHelpButton{
        id: helpButton
        tipText: i18n.tr("pc_export_settings_remove_aigc_watermark_switch_subtext")
        anchors.verticalCenter: checkbox.verticalCenter
    }
}
