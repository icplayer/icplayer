function setUpFractionsShowAnswersPresenter(testCase, isSelectingFromRightToLeft) {
    testCase.presenter = AddonFractions_create();
    testCase.presenter.$view = $('<div><div class="FractionsWrapper"></div></div>');
    testCase.presenter.configuration.addonId = "Fractions1";
    testCase.presenter.configuration.isAnswer = true;
    testCase.presenter.configuration.isNotActivity = false;
    testCase.presenter.configuration.correctAnswer = 2;
    testCase.presenter.configuration.isSelectingFromRightToLeft = isSelectingFromRightToLeft;
    testCase.presenter.currentSelected.item = ["Fractions1", false, false, false, false, false];

    testCase.stubs = {
        clear: sinon.stub(testCase.presenter, "clear"),
        markCorrectAnswerAsSelected: sinon.stub(testCase.presenter, "markCorrectAnswerAsSelected"),
        markElementAsSelected: sinon.stub(testCase.presenter, "markElementAsSelected")
    };
}

function getFractionsMarkedElements(stub) {
    return stub.args.map(function (args) {
        return args[0];
    });
}

function setFractionsSelectedElements(presenter, items) {
    const counter = items.filter(function (item) { return item === true; }).length;
    presenter.setState(JSON.stringify({
        Counter: counter,
        currentItems: ["Fractions1"].concat(items),
        visible: true,
        initialMarks: 0,
        wasDisable: false,
        isDisable: false
    }));
    presenter.markElementAsSelected.reset();
}

TestCase("[Fractions] Show answers - default order", {
    setUp: function () {
        setUpFractionsShowAnswersPresenter(this, false);
    },

    'test given default order when getting show answers order then elements are ordered from first to last': function () {
        assertEquals([1, 2, 3, 4, 5], this.presenter.getShowAnswersElementsOrder());
    },

    'test given nothing selected when show answers then first elements are selected': function () {
        this.presenter.showAnswers();

        assertEquals([1, 2], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    },

    'test given nothing selected when gradual show answers then first elements are selected': function () {
        this.presenter.gradualShowAnswers({moduleID: "Fractions1"});

        assertEquals([1, 2], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    },

    'test given too many selected elements when show answers then first selected elements are kept': function () {
        setFractionsSelectedElements(this.presenter, [true, false, true, true, true]);

        this.presenter.showAnswers();

        assertEquals([1, 3], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    }
});

TestCase("[Fractions] Show answers - select from right to left", {
    setUp: function () {
        setUpFractionsShowAnswersPresenter(this, true);
    },

    'test given right to left order when getting show answers order then elements are ordered from last to first': function () {
        assertEquals([5, 4, 3, 2, 1], this.presenter.getShowAnswersElementsOrder());
    },

    'test given nothing selected when show answers then last elements are selected': function () {
        this.presenter.showAnswers();

        assertEquals([5, 4], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    },

    'test given nothing selected when gradual show answers then last elements are selected': function () {
        this.presenter.gradualShowAnswers({moduleID: "Fractions1"});

        assertEquals([5, 4], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    },

    'test given one element selected when show answers then selected element is kept and missing ones are taken from the end': function () {
        setFractionsSelectedElements(this.presenter, [true, false, false, false, false]);
        this.presenter.configuration.correctAnswer = 3;

        this.presenter.showAnswers();

        assertEquals([5, 4, 1], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    },

    'test given too many selected elements when show answers then last selected elements are kept': function () {
        setFractionsSelectedElements(this.presenter, [true, false, true, true, true]);

        this.presenter.showAnswers();

        assertEquals([5, 4], getFractionsMarkedElements(this.stubs.markCorrectAnswerAsSelected));
    }
});
