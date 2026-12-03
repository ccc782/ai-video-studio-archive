mimport QtQuick
import QtQuick.Controls
import GeneralBiz
import MaterialPanel
import GeneralBizUI

import VECreator


OnlineResourceInfoView {
    id:root
    property OnlineFilterInfoViewModel viewModel : null
    baseViewModel: viewModel
    width: 86
    height: 86
    onViewModelChanged: {
        if (viewModel) viewModel.qmlInit()
    }
}
