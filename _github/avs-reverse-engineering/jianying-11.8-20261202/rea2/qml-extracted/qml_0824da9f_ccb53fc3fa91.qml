8import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import Player
import GeneralBizUI
PlayerRulerItem{
    id: root
    onViewModelChanged: {
        if(viewModel){
            root.initSlots();
        }
    }
}