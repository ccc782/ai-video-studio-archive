import QtQml.Models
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

    property var viewModel: TCDraftInspectorStickerBaseViewModel{}
    
    TCStickerEditSettingSubView {
        id: settingView

        anchors.fill: parent
    }
    
    Component.onCompleted: {
        viewModel.addSubViewModel(settingView.viewModel)
    }
}
