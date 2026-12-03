import QtQuick
import TimeLine
import VECreator

import FusionUI
Item {
    id: root
    visible: true
    property ObjectLockedRangeViewModel viewModel: nil
    Repeater {
        model: viewModel
        Rectangle {
            x: model.ObjectLockedRangeStart * root.width
            y: 0
            width: model.ObjectLockedRangeLength * root.width
            height: 2
            color: LVColor.State_Warning_Default
            visible: model.ObjectLockedRangeVisible
        }
    }
}
