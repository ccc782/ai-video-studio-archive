6/**************************************************************************
 *   @fileName      CommercialCapsuleButtons.qml
 *   @projectName   VideoFusion
 *   @date          2023-04-12
 *   @author        全泽宇
 *   @brief         胶囊按钮（可商用）
 *   @copyright     Copyright © 2023 Bytedance All rights reserved.
 **************************************************************************/
import QtQuick 2.15
import VECreator
import GeneralBiz
import GeneralBizUI


VECapsuleButtons {
    id: businessSwitchBtn
    visible: canShow && !appContext.isEnterpriseEdition && CommercialMaterialUtil.enableFilterUncommericeMaterial
    height: visible ? implicitedHeight : 0
    model: isTemplateCreator ? [i18n.tr("pc_all"), i18n.tr("pc_commercial_icon_ok"), i18n.tr("jianying_commercial_info_paid_template_available"), i18n.tr("jianying_commercial_info_commercial_template_available")]
        :[i18n.tr("pc_all"), i18n.tr("pc_commercial_icon_ok")]

    property QtObject viewModel: null
    property bool canShow: true
    property bool isTemplateCreator: false
    Binding on selectedIndex {
        value: viewModel.filterType !== undefined ? viewModel.filterType : viewModel.inBusinessType
    }

    onSelectedIndexChanged: {
        // 0: 全部； 1: 可商用
        console.log("onSelectedIndexChanged", selectedIndex, viewModel)
        if (viewModel?.filterType !== undefined) {
            viewModel.filterType = selectedIndex
        } else {
            viewModel.setBusinessType(selectedIndex === 1)
        }
    }
}
