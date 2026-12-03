import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import Purchase
import FusionUI
PanelSettingCommonViewContentColumn {
    id: root

    property var viewModel: DraftInspectorMultipleSelectionPropertiesViewModel{}

    Component.onCompleted: {
        viewModel.addSubViewModel(settingView.viewModel)
    }

    MultiSelectEditSettingSubView {
        id: settingView
        width: parent.width
    }
}
