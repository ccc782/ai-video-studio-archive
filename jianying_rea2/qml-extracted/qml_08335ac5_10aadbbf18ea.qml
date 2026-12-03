Timport QtQuick
import QtQuick.Shapes
import FusionUI
import TimeLine

import VECreator

Rectangle {
    id: root

    required property TimelineTrackViewModel viewModel
    property bool hightlighted: viewModel && (viewModel.selected || viewModel.highlighted)

    enabled: viewModel ? viewModel.enabled : true
    x: viewModel.x
    y: viewModel.y
    width: viewModel.width
    height: viewModel.height
    color: viewModel.hightlighted ? viewModel.trackHighlightColor : viewModel.trackBgColor
    Component.onCompleted: {
        viewModel.componentCompleted();
    }
}
