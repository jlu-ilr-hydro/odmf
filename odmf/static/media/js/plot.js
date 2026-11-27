/**
 * @author philkraf
 *
 * TODO: Move line dialog to extra template and fill on server side
 */

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

function seterror(jqhxr, textStatus, errorThrown) {
	set_error(jqhxr.responseText)
}

function gettime(startOrEnd) {
	let timespan = $('#prop-timeselect').val()
	if (timespan < 0) {
		return timespan * 1;
	}
	let res = $('#prop-' + startOrEnd + 'date').val();
	if (res) {
		res += ' ' + ($('#prop-' + startOrEnd + 'time').val() || '00:00:00');
	} else {
		return -90
	}
	return res;
}

function download_on_post(url, data) {
	let form = $('<form>').attr("action", url).attr("method", "POST").attr("target", "_blank")
	$.each(data, (key, value) => {
		let input = $('<input>').attr("type", "hidden").attr("name", key).val(value)
		form.append(input)
	})
	console.debug(form.html())
	$(form).appendTo('body').trigger('submit')
}

function set_content_tree_handlers() {
	$('.removeline').on('click', event => {
		let btn = $(event.currentTarget);
		window.plot.removeline(btn.data('subplot'), btn.data('lineno')).apply()
	})
	$('.showdataset').on('click', event => {
		let btn = $(event.currentTarget)
		let sp = btn.data('subplot')
		let line = btn.data('lineno')
		let dsl = $(`#datasetlist_${sp}_${line}`)
		let l = window.plot.subplots[sp].lines[line]
		if (!dsl.html()) {
			$.getJSON(
				'linedatasets.json',
				{
					valuetype: l.valuetype,
					site: l.site,
					instrument: l.instrument,
					level: l.level,
					start: window.plot.start,
					end: window.plot.end,
				},
				data => {
					let home = odmf_ref('/dataset')
					let html = ''
					if (data && data.length > 0) {
						html += data.map(item => `<li><a href="${home}/${item.id}">${item.label}</a></li>`).reduce((acc, v) => acc + '\n' + v);
					} else {
						html = '<li>No datasets found</li>'
					}
					$(`#datasetlist_${sp}_${line}`).html(html)
				}
			);
		} else {
			dsl.html('');
		}

	})

	$('.moveline').on('click', event => {
		let btn = $(event.currentTarget)
		let sp = plot.subplots[btn.data('subplot')]
		let lineno = +btn.data('lineno')
		let target_lineno = +lineno + (+btn.data('move'))
		if (target_lineno >= 0 && target_lineno <= sp.lines.length) {
			let line = sp.lines[lineno]
			sp.lines.splice(lineno, 1)
			sp.lines.splice(target_lineno, 0, line)
			window.plot.apply()
		}

	})
	$('.sp-logsite-list').on('change', event => {
		let div = $(event.currentTarget)
		let subplot = div.data('subplot');
		let site = div.val() * 1;
		window.plot.subplots[subplot].logsite = site || null;
		window.plot.apply()
	});
	$('.sp-tools').on('show.bs.dropdown', event => {
		let subplot = $(event.currentTarget).data('subplot');
		let act_site = window.plot.subplots[subplot].logsite
		let html = `<option class="sp-logsite-item" data-subplot="${subplot}" value="">no logs</option>\n`
		let sites = window.plot.get_sites(subplot).map(value => `<option class="sp-logsite-item" data-subplot="${subplot}" value="${value}">#${value}</option>`)
		if (sites.length) html += sites.reduce((acc, v) => acc + '\n' + v)

		let sp_select = $(`.sp-logsite-list[data-subplot=${subplot}]`)
		sp_select.html(html)
		sp_select.val(act_site)

	});

	$('.sp-remove-button').on('click', event => {
		window.plot.removesubplot(
			$(event.currentTarget).data('subplot')
		);
	})
	$('.sp-changeylimit-button').on('click', event => {
		window.plot.changeylimit($(event.currentTarget).data('subplot'))
	})
	$('.editline').on('click', (event) => {
		let dlg = $('#line-editor')
		dlg.show();
		$('#nl-name').focus();
		let button = $(event.currentTarget);
		let sp = button.data('subplot')
		let ln = button.data('lineno')
		dlg.data('subplot', sp);
		dlg.data('lineno', ln);
		dlg.data('replace', button.data('replace'));
		let plot = window.plot;
		let line = { linestyle: '-' }
		if (!(sp >= 0)) {
			$('#error').html('#' + button.id + ' has no subplot').parent().parent().fadeIn()
		}
		else if (ln >= 0) {
			line = plot.subplots[sp].lines[ln]
		}
		lineDialogPopSelect(line.valuetype, line.site, () => { line_to_dialog(line) })

	});


}

const lineAttributeRequests = new Map()
let lineValueTypesRequest

function get_line_attributes(line) {
	let key = `${line.valuetype}:${line.site}`
	if (!lineAttributeRequests.has(key)) {
		let request = $.getJSON(odmf_ref('/dataset/attributes'), {
			valuetype: line.valuetype,
			site: line.site,
			onlyaccess: true,
		})
		lineAttributeRequests.set(key, request)
		request.fail((jqxhr, textStatus, errorThrown) => {
			lineAttributeRequests.delete(key)
			seterror(jqxhr, textStatus, errorThrown)
		})
	}
	return lineAttributeRequests.get(key)
}

function get_line_value_types() {
	if (!lineValueTypesRequest) {
		lineValueTypesRequest = $.getJSON(odmf_ref('/valuetype/json'))
		lineValueTypesRequest.fail((jqxhr, textStatus, errorThrown) => {
			lineValueTypesRequest = null
			seterror(jqxhr, textStatus, errorThrown)
		})
	}
	return lineValueTypesRequest
}

function update_line_display_name(line, update) {
	$.when(get_line_attributes(line), get_line_value_types()).done((attributes, valueTypes) => {
		update(line_display_name(line, attributes[0], valueTypes[0]))
	})
}

function line_display_name(line, attributes, valueTypes) {
	let name = (line.name || '').trim()
	if (name) {
		return name
	}

	let valuetypeList = valueTypes || (attributes && attributes.valuetype)
	let valuetype = valuetypeList && valuetypeList.find(item => String(item.id) === String(line.valuetype))
	name = `${valuetype ? valuetype.name : line.valuetype} at #${line.site}`
	let level = Number(line.level)
	if (line.level !== null && line.level !== undefined && String(line.level).trim() !== '' && Number.isFinite(level)) {
		name += `(${level} m)`
	}
	if (line.instrument) {
		let instrument = attributes && attributes.source.find(item => String(item.id) === String(line.instrument))
		name += ` using ${instrument ? instrument.name : line.instrument}`
	}
	if (window.plot.aggregate) {
		name += ` (${line.aggregatefunction || 'mean'}/${window.plot.aggregate})`
	}
	return name
}

class Plot {
	constructor() {
		let saved_plot = JSON.parse(localStorage.getItem('plot'))
		if (saved_plot && !$.isEmptyObject(saved_plot)) {
			this.name = saved_plot.name || ''
			this.path = saved_plot.path || ''
			this.start = saved_plot.start || gettime('start')
			this.end = saved_plot.end || gettime('end')
			this.legend = saved_plot.legend
			this.columns = saved_plot.columns || 1
			this.aggregate = saved_plot.aggregate || ''
			this.height = saved_plot.height || 640
			this.width = saved_plot.width || 480
			this.subplots = saved_plot.subplots || []
			this.timezone = saved_plot.timezone || timeZone

		} else {
			this.name = 'Unnamed plot'
			this.path = ''
			this.start = gettime('start')
			this.end = gettime('end')
			this.legend = true
			this.columns = 1
			this.aggregate = ''
			this.height = 640
			this.width = 480
			this.subplots = []
			this.timezone = timeZone

		}
	}
	update(obj) {
		for (let key in obj) {
			if (obj.hasOwnProperty(key)) {
				this[key] = obj[key]
			}
		}
		this.render()
		return this
	}
	render(do_apply = true) {
		$('#plot').html(' Loading image...').addClass('display-1').addClass('semitransparent');
		let startTime = Date.now()
		$.ajax({
			method: 'POST',
			url: odmf_ref('/plot/figure'),
			contentType: 'application/json',
			processData: false,
			data: JSON.stringify(this, null, 4),
			dataType: 'html'
		})
			.done((result) => {
				$('#plot').html(result);
				$('#plot-reload-button').addClass('d-none')
				$('#plot').removeClass('semitransparent').removeClass('display-1')
				set_error('')
				let renderTime = Date.now() - startTime
				$('#rendertime').html(renderTime.toString() + ' ms')
				if (renderTime > 1000) {
					$('#autoreload_switch').prop('checked', false)
				}
			})
			.fail(seterror);
		if (do_apply) {
			return this.apply()
		} else {
			return this
		}

	}
	profile() {
		let startTime = Date.now()
		$('#plot').html(' Loading profile...').addClass('display-1').addClass('semitransparent');
		$.ajax({
			method: 'POST',
			url: odmf_ref('/plot/fg-data-profiling'),
			contentType: 'application/json',
			processData: false,
			data: JSON.stringify(this, null, 4),
			dataType: 'html'
		})
			.done((result) => {
				$('#plot').html(result).removeClass('semitransparent').removeClass('display-1')
				$('#plot-reload-button').addClass('d-none')
				$('.dropdown-toggle').dropdown();
				set_error('')
				let renderTime = Date.now() - startTime
				$('#rendertime').html(renderTime.toString() + ' ms')
			})
			.fail(seterror);
		return this;
	}

	addsubplot() {
		this.subplots.push({ lines: [], ylim: null, logsite: null });
		return this.apply()
	}

	/** Updates all plot related widgets on the site using the current plot object
	 **/
	apply(width, height) {
		if (width) {
			this.width = width
		}
		if (height)
			this.height = height
		if (this.columns > this.subplots.length) {
			this.columns = Math.max(1, this.subplots.length);
		}
		let txt_plot = JSON.stringify(this, null, 4);
		$('#plot-name').html(this.name)
		let href = odmf_ref('/download/' + this.path)
		$('#plot-path').html(this.path + '/' + this.name + '.plot')


		if (plot.start < 0) {
			$('#prop-timeselect').val(plot.start)
			let today = new Date();
			$('#prop-enddate').val(today.toISOString().split(/[T,\s]/)[0])
			today.setFullYear(today.getFullYear() - 1)
			$('#prop-startdate').val(today.toISOString().split(/[T,\s]/)[0])


		} else if (plot.start) {
			$('#timeselect').val('')
			$('#startdate').val(plot.start.split(/[T,\s]/)[0])
		}
		if (plot.end && !(plot.end < 0)) {
			$('#enddate').val(plot.end.split(/[T,\s]/)[0])
		}
		$('#prop-columns').val(plot.columns).attr('max', Math.max(1, plot.subplots.length))
		$('#prop-aggregate').val(plot.aggregate || '')
		$('#prop-timezone').val(plot.timezone || timeZone).trigger('change.select2')
		$('#prop-legend').prop('checked', plot.legend)
		$('#prop-description').val(plot.description)

		$('#content-tree .subplot').remove();
		let autoreload = $('#autoreload_switch').prop('checked');

		this.subplots.forEach((subplot, index) => {
			let txt = $('#subplot-template').html()
				.replace(/§position§/g, index)
				.replace(/§logsite§/g, subplot.logsite || ' -?-')
			let obj = $(txt);
			let line_template = $('#line-template').html()
			subplot.lines.forEach((line, lineindex) => {
				let line_name = $('<span>').addClass('line-name').text(line_display_name(line))
				let line_html = line_template.replace(/§sp_pos§/g, index).replace(/§i§/g, lineindex).replace(/§linename§/g, line_name.prop('outerHTML'))
				for (let k in line) {
					line_html = line_html.replace('§' + k + '§', line[k])
				}
				let ul = obj.find('#line-list');
				let nl = ul.find('.newline')
				let line_element = $(line_html)
				nl.before(line_element);
				if (!(line.name || '').trim()) {
					update_line_display_name(line, name => {
						line_element.find('.line-name').text(name)
					})
				}
			})
			$('#ct-new-subplot').before(obj);
		})
		localStorage.setItem('plot', txt_plot);
		$('#property-summary').html($('#prop-timeselect :selected').text() + ' / ' + $('#prop-aggregate :selected').text())
		$('#json-row pre').html(txt_plot);
		set_content_tree_handlers();
		if (autoreload) {
			return this.render(false);
		} else {
			$('#plot-reload-button').css('top', this.height / 2).css('left', this.width / 3).removeClass('d-none')
			$('#plot').addClass('semitransparent')
			return this
		}

	}
	removesubplot(id) {
		this.subplots.splice(id, 1);
		return this.apply()
	}
	changeylimit(subplot) {
		let text = prompt('Enter the y axis limit as min,max, eg. 0.5,1.5.').split(',');
		try {
			this.subplots[subplot].ylim = [parseFloat(text[0]), parseFloat(text[1])];
		} catch (e) {
			$('#error').html('Edit line failed: ' + e.toString());
		}
		return this.apply()

	}

	get_sites(subplot) {
		// Creates
		return Array.from(
			new Set(
				this.subplots[subplot].lines.map(line => line.site)
			)
		)
	}


	// *********************************************
	// Line management
	removeline(subplot, line) {
		let sp = this.subplots[subplot];
		if (sp && line >= 0)
			sp.lines.splice(line, 1);
		return this
	}

	toString() {
		if (this.start < 0) {
			let txt = 'last ' + (this.start * -1) + ' days'
			if (this.aggregate) txt += ' agg: ' + this.aggregate
			return txt
		}
		return this.start.toString().slice(0, 10) + ' - ' + this.end.toString().slice(0, 10) + ', agg: ' + this.aggregate
	}
}

function line_from_dialog() {
	return {
		name: ($('#nl-name').val() || '').trim(),
		valuetype: parseInt($('#nl-value').val()),
		site: parseInt($('#nl-site').val()),
		instrument: parseInt($('#nl-instrument').val()),
		level: parseFloat($('#nl-level').val()),
		color: $('#nl-color').val(),
		linestyle: $('#nl-linestyle').val(),
		marker: $('#nl-marker').val(),
		linewidth: parseInt($('#nl-linewidth').val()),
		aggregatefunction: $('#nl-aggregation').val()
	}
}

function line_to_dialog(line) {
	let dlg = $('#line-editor')
	let sp = dlg.data('subplot')
	let ln = dlg.data('lineno')
	let repl = dlg.data('replace')
	$('#newline-subplot').html(`${sp} line ${ln} - ${repl}`);
	$('#nl-name').val(line.name)
	$('#nl-value').val(line.valuetype)
	$('#nl-site').val(line.site)
	$('#nl-instrument').val(line.instrument)
	$('#nl-level').val(line.level)

	$('#nl-color').val(line.color);
	$('#nl-linestyle').val(line.linestyle);
	$('#nl-marker').val(line.marker);
	$('#nl-linewidth').val(line.linewidth || 1);
	$('#nl-aggregation').val(line.aggregatefunction);
}

function make_option_html(data, get_value, get_name) {
	let html = '<option class="firstoption" value="">Please select...</option>\n';
	$.each(data, function (index, item) {
		html += `<option value="${get_value(item)}">${get_name(item)}</option>\n`;
	});
	return html
}

function lineDialogPopSelect(valuetype, site, set_values) {
	$('#line-editor .form-control').prop('disabled', true)
	$.getJSON(
		odmf_ref('/dataset/attributes'),
		{
			valuetype: valuetype,
			site: site,
			onlyaccess: true,
		},
		(data) => {
			$('#nl-value').html(
				make_option_html(data.valuetype, x => x ? x.id : null, x => x ? x.name : '')
			);
			$('#nl-instrument').html(
				make_option_html(data.source, x => x ? x.id : null, x => x ? x.name : '')
			)
			$('#nl-site').html(
				make_option_html(data.site, x => x ? x.id : null, x => `#${x.id} (${x.name})`)
			)

			let nl_level = $('#nl-level')
			// Check if there are levels in the available datasets
			if (data.level.some(x => x)) {
				nl_level.html(
					make_option_html(data.level, x => x ? x.toString() : null, x => x ? x.toString() : 'N/A')
				)
				nl_level.parent('.row').show(200)
			} else {
				nl_level.parent('.row').hide(200)
			}

			if (set_values) {
				set_values()
			}
			$('#line-editor .form-control').prop('disabled', false)

		}
	);


}


function set_line_dialog_handlers() {
	$('#line-editor .dataset-select').on('change', () => {
		let line = line_from_dialog()
		let valuetype = parseInt($('#nl-value').val())
		let site = parseInt($('#nl-site').val())
		lineDialogPopSelect(valuetype, site, () => { line_to_dialog(line) })

		if (site && valuetype && (line.linestyle || line.marker)) {
			$('#nl-OK').prop('disabled', false);
		} else {
			$('#nl-OK').prop('disabled', true);
		}

	});

	$('#line-editor .nl-style').on('change', () => {
		let valuetype = parseInt($('#nl-value').val())
		let site = parseInt($('#nl-site').val())
		let linestyle = $('#nl-linestyle').val()
		let marker = $('#nl-marker').val()
		if (site && valuetype && (linestyle || marker)) {
			$('#nl-OK').prop('disabled', false);
		} else {
			$('#nl-OK').prop('disabled', true);
		}

	})
	$('.nl-cancel').on('click', () => {
		let dlg = $('#line-editor')
		dlg.hide();
	});
	$('#nl-OK').on('click', () => {
		let dlg = $('#line-editor')
		let plot = window.plot
		let line = line_from_dialog()
		let sp_no = dlg.data('subplot')
		let line_no = dlg.data('lineno')
		let replace = dlg.data('replace')
		if (!(sp_no >= 0)) console.warn('Somehow the dialog was opened but received no subplot')

		let sp = plot.subplots[sp_no]

		if (replace == 'replace') {
			sp.lines[line_no] = line
		} else {
			sp.lines.push(line)
		}
		dlg.hide();
		plot.apply()
	});

}

function get_all_lines() {
	return window.plot.subplots.map(sp => sp.lines).flat()
}

function makeExportDialog() {
	$('.timeindex_from_line').remove()
	$('#export-method').append(
		get_all_lines().map(
			(line, index) => {
				let option = $('<option>')
					.val(index)
					.addClass('timeindex_from_line')
					.text(`Timesteps from ${line_display_name(line)}`)
				if (!(line.name || '').trim()) {
					update_line_display_name(line, name => {
						option.text(`Timesteps from ${name}`)
					})
				}
				return option
			}
		)
	)
	$('#export-plot').val(JSON.stringify(window.plot))
	$('#export-method').on('change', e => {
		if ($(e.currentTarget).val() === 'regular') {
			$('#export-grid').parents('.row').show(200)
		} else {
			$('#export-grid').parents('.row').hide(200)
		}
	}).val('union').change()
	$('#export-interpolation-method').on('change', e => {
		if ($(e.currentTarget).val()) {
			$('#export-interpolation-limit').parents('.row').show(200)
		} else {
			$('#export-interpolation-limit').parents('.row').hide(200)
		}
	}).val('').change()

}

$(() => {
	window.plot = new Plot()
	window.plot.apply()
	// $(".date").datetimepicker({format: 'YYYY-MM-DD HH:mm'})
	$('#addsubplot').prop('disabled', false);

	$('#btn-clf').on('click', function () {
		if (confirm('Are you sure to delete the plot?')) {
			let plot = window.plot
			plot.subplots = [];
			plot.aggregate = null
			plot.columns = 1
			plot.apply()
		}
	});
	$('#addsubplot').on('click', e => {
		window.plot.addsubplot()
	})
	// Fluid layout doesn't seem to support 100% height; manually set it
	$(window).resize(() => {
		let plotElement = $('#plot');
		let po = plotElement.offset();
		po.totalHeight = $(window).height();
		po.em1 = parseFloat(getComputedStyle(plotElement[0]).fontSize);
		let plotHeight = po.totalHeight - po.top - 2 * po.em1;
		plotElement.height(plotHeight);
		window.plot.apply(plotElement.width(), plotHeight)
	});

	$(window).resize();

	set_line_dialog_handlers()

	$('.do-reload').on('click', () => {
		window.plot.render()
	});

	$('.do-apply').on('change', () => {
		window.plot.apply()
	})
	$('#plot-save').on('click', () => {
		$.post(odmf_ref('/plot/filedialog/save/'), {
			plot: JSON.stringify(window.plot, null, 4),
			path: window.plot.path + '/' + window.plot.name + '.plot'
		})
			.done(() => { window.plot.apply() })
			.fail(seterror)
	})
	$('#profile-create').on('click', () => {
		window.plot.profile()
	})


	$('.figure-export').on('click', event => {
		let fmt = $(event.currentTarget).data('format');
		if (fmt) {
			download_on_post('image', { format: fmt, plot: JSON.stringify(window.plot, null, 4) })
		}
	})


	$('#file-dialog').on('show.bs.modal', event => {
		let path = encodeURIComponent(window.plot.path)
		$('#file-dialog-content').load('filedialog/?path=' + path)
	})
	$('#export-dialog').on('show.bs.modal', makeExportDialog)
	$('#autoreload_switch').on('change', event => {
		if ($(event.currentTarget).prop('checked')) {
			window.plot.render()
		}
	})
	$('.killplotfn').on('click', function () {
		var fn = $(this).html();
		if (confirm('Do you really want to delete your plot "' + fn + '" from the server'))
			$.post('deleteplotfile', { filename: fn }, seterror);
	});

	$('#manualTimeControl').toggleClass('d-none', plot.start < 0)

	$('.prop-time').on('change', event => {
		let start = $('#prop-timeselect').val()
		$('#manualTimeControl').toggleClass('d-none', !(start === 'manual'))

		plot.start = gettime('start')
		plot.end = gettime('end')
		plot.apply()
	})
	$('#prop-timezone').on('change', () => {
		plot.timezone = $('#prop-timezone').val()
		plot.apply()
	})
	$('#prop-aggregate').on('change', () => {
		plot.aggregate = $('#prop-aggregate').val()
		plot.apply()
	})
	$('#prop-columns').on('change', () => {
		plot.columns = parseInt($('#prop-columns').val())
		plot.apply()
	})
	$('#prop-legend').on('change', () => {
		plot.legend = $('#prop-legend').prop('checked')
		plot.apply()
	})
	$('#prop-description').on('change', () => {
		plot.description = $('#prop-description').val()
	})

	$('#prop-OK').on('click', event => {
		let plot = window.plot
		plot.apply()
	});



});



