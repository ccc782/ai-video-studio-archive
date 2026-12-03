import QtQml.Models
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

    property var viewModel: TCDraftInspectorTextPropertyViewModel{}
    
    TCTextPropertySettingView {
        id: settingView

        anchors.fill: parent
    }
    
    Component.onCompleted: {
        settingView.baseViewModel = viewModel.handler()
    }
}
