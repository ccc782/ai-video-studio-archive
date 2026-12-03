
import QtQuick
import QtQuick.Shapes
import FusionUI
import TimeLine

import VECreator

MainTimeLineTrackBase {
    id: root

    viewModel: MainTimeLineTrackViewModel{}
    Component.onCompleted: {
        viewModel.componentCompleted();
    }


}
