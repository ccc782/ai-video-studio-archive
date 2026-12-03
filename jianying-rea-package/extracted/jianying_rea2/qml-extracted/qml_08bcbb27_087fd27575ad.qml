7import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel
import VECreator
import FusionUI

import GeneralBizUI
PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: TCDraftInspectorStickerAnimationViewModel{}
    
    TCStickerAnimationSettingSubView {
        id: settingView

        anchors.fill: parent

        is_shape: true
    }
    
    Component.onCompleted: {
        viewModel.addSubViewModel(settingView.stickerAnimationViewModel)
    }
}
