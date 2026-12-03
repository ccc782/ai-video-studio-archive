import QtQml.Models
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

    property var viewModel: TCDraftInspectorStickerLayoutViewModel{}
    
    TCStickerResponsiveLayoutSettingSubView {
        id: settingView

        anchors.fill: parent
    }
    
    Component.onCompleted: {
        viewModel.addSubViewModel(settingView.viewModel)
    }
}
