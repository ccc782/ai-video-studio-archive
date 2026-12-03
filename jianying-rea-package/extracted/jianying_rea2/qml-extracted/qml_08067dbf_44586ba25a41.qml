"import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel
import GeneralBizUI

import VECreator
import PersonalPage
import CopyRightDetect

Item{
	id: root
    property VECommonGridItemViewModel baseViewModel: null
    
    onBaseViewModelChanged: {
        baseViewModel.setQuickItem(this)
    }
    
	MusicBaseItem{
        baseViewModel: root.baseViewModel
		anchors.fill: parent
	}

}
