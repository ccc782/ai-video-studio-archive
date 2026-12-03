Nimport QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import MaterialPanel
import GeneralBizUI

import VECreator
import FusionUI
import FunctionPanel

OnlineResourceInfoView {
    id: root
    property InspirationItemViewModel viewModel  
    baseViewModel: viewModel
    width: viewModel ? viewModel.width : 100
    height: viewModel ? viewModel.height : 100
    downloadable: false
    selectBorderVisible: false
    favbtnVisible: false
    ignoreMouseExitedHover: true
    importBtnVisible:  false
    isElideRight: true
}

