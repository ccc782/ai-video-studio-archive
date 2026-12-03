import QtQuick
import TimeLine

import VECreator
import FusionUI
Item {
    id: root
    readonly property MainTimeLineCloseGapViewModel viewModel: MainTimeLineCloseGapViewModel {}

    Repeater {
        model: viewModel.closeGapListModel
        Rectangle {
            x: SegmentX
            y: SegmentY
            width: SegmentWidth
            height: SegmentHeight
            radius: 4
            color: LVColor.Transparency_White_020
            visible: true
        }
    }
}
